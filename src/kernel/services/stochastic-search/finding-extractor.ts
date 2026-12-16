import { z } from 'zod';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type {
    StochasticFindingCategory,
    StochasticFindingRecord,
    StochasticRunRecord,
} from '../../contracts/stochastic-search';

const categorySchema = z.enum([
    'fact',
    'observation',
    'idea',
    'hypothesis',
    'interpretation',
    'recommendation',
    'question',
    'limitation',
    'other',
]);
const extractionSchema = z
    .object({
        findings: z.array(
            z
                .object({
                    verbatim: z.string().min(1),
                    normalized: z.string().min(1),
                    category: categorySchema,
                    qualifiers: z.string().nullable(),
                })
                .strict(),
        ),
    })
    .strict();

export interface ExtractionSegment {
    text: string;
    start: number;
    end: number;
    opaque: boolean;
}

export class FindingExtractionError extends Error {
    constructor(
        message: string,
        readonly truncated: boolean,
        readonly findings: StochasticFindingRecord[],
    ) {
        super(message);
        this.name = 'FindingExtractionError';
    }
}

function parseJsonObject(content: string): unknown {
    const unfenced = content
        .replace(/^\s*```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/, '')
        .trim();
    try {
        return JSON.parse(unfenced) as unknown;
    } catch {
        /* Try a bounded repair below. */
    }
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('No complete JSON object was returned');
    const bounded = unfenced.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(bounded) as unknown;
}

function heuristicFindings(input: {
    researchId: string;
    analysisVersion: number;
    run: StochasticRunRecord;
    segment: ExtractionSegment;
    segmentIndex: number;
    firstSequence: number;
}): StochasticFindingRecord[] {
    const output: StochasticFindingRecord[] = [];
    const sentence = /(?:^|\n)\s*(?:[-*+]\s+|\d+[.)]\s+)?([^\n.!?]+[.!?]?)/g;
    let match: RegExpExecArray | null;
    let offset = 0;
    while ((match = sentence.exec(input.segment.text)) !== null) {
        const text = match[1]?.trim();
        if (!text) continue;
        const local = input.segment.text.indexOf(text, offset);
        if (local < 0) continue;
        offset = local + text.length;
        const sequence = input.firstSequence + output.length;
        output.push({
            id: `${input.researchId}:${input.run.id}:${sequence}`,
            researchId: input.researchId,
            analysisVersion: input.analysisVersion,
            runId: input.run.id,
            sequence: input.run.sequence * 100000 + sequence,
            verbatim: text,
            normalized: text.toLocaleLowerCase(),
            category: 'other',
            qualifiers: null,
            sourceSegment: input.segmentIndex,
            sourceStart: input.segment.start + local,
            sourceEnd: input.segment.start + local + text.length,
            heuristic: true,
            createdAt: Date.now(),
        });
    }
    return output;
}

/** Lightweight Markdown-aware segmentation; code and table blocks remain verbatim. */
export function segmentAnswer(answer: string): ExtractionSegment[] {
    const lines = answer.split(/\n/);
    const segments: ExtractionSegment[] = [];
    let offset = 0;
    let textStart = 0;
    let textLines: string[] = [];
    let codeFence: string | null = null;
    let opaqueLines: string[] = [];
    let opaqueStart = 0;
    const flushText = (end: number) => {
        const text = textLines.join('\n').trim();
        if (text) {
            const leading = textLines.join('\n').indexOf(text);
            segments.push({ text, start: textStart + Math.max(leading, 0), end, opaque: false });
        }
        textLines = [];
    };
    const flushOpaque = (end: number) => {
        const text = opaqueLines.join('\n');
        if (text.trim()) segments.push({ text, start: opaqueStart, end, opaque: true });
        opaqueLines = [];
    };
    for (const line of lines) {
        const lineStart = offset;
        const lineEnd = offset + line.length;
        if (codeFence) {
            opaqueLines.push(line);
            if (line.trimStart().startsWith(codeFence)) {
                flushOpaque(lineEnd);
                codeFence = null;
            }
        } else if (/^\s*```|^\s*~~~/.test(line)) {
            flushText(lineStart);
            opaqueStart = lineStart;
            opaqueLines = [line];
            codeFence = line.trim().slice(0, 3);
        } else if (/^\s*\|.*\|\s*$/.test(line)) {
            flushText(lineStart);
            if (opaqueLines.length === 0) opaqueStart = lineStart;
            opaqueLines.push(line);
        } else {
            flushOpaque(lineStart);
            if (textLines.length === 0) textStart = lineStart;
            textLines.push(line);
        }
        offset = lineEnd + 1;
    }
    if (codeFence || opaqueLines.length) flushOpaque(offset);
    flushText(offset);
    return segments;
}

export class FindingExtractor {
    constructor(private readonly llm: ILLMClientService) {}

    async extract(input: {
        researchId: string;
        analysisVersion: number;
        run: StochasticRunRecord;
        provider: string;
        model: string;
    }): Promise<StochasticFindingRecord[]> {
        if (!input.run.answer) return [];
        const segments = segmentAnswer(input.run.answer);
        const findings: StochasticFindingRecord[] = [];
        let seq = 0;
        for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
            const segment = segments[segmentIndex];
            if (!segment || segment.opaque) continue;
            const prompt = `Разложи ответ на атомарные утверждения: каждое утверждение должно передавать одну единицу информации. Сохраняй verbatim-формулировки из текста; не превращай гипотезы, идеи, мнения и рекомендации в факты. Нормализуй только для сравнения. Верни JSON-объект строго по схеме: {"findings":[{"verbatim":"...","normalized":"...","category":"fact|observation|idea|hypothesis|interpretation|recommendation|question|limitation|other","qualifiers":null}]}. Поле qualifiers — условия, даты, версии и область применимости или null.\n\nОтвет для анализа:\n${segment.text}`;
            let parsed: z.infer<typeof extractionSchema> | undefined;
            let lastError = '';
            let schemaRetried = false;
            let truncationRetried = false;
            for (let attempt = 0; attempt < 3; attempt++) {
                const response = await this.llm.chat(
                    [
                        {
                            role: 'user',
                            content: schemaRetried
                                ? `${prompt}\n\nИсправь формат. Ошибка предыдущего ответа: ${lastError}`
                                : prompt,
                        },
                    ],
                    {
                        provider: input.provider,
                        model: input.model,
                        temperature: 0,
                        maxTokens: truncationRetried ? 8192 : 4096,
                        priority: 'low',
                        responseFormat: { type: 'json_object' },
                        cacheScope: {
                            sessionId: `${input.run.id}:extract:${attempt}`,
                            role: 'stochastic-search-extraction',
                        },
                    },
                );
                if (response.finishReason === 'MAX_TOKENS' && !truncationRetried) {
                    truncationRetried = true;
                    continue;
                }
                try {
                    const candidate = parseJsonObject(response.content);
                    const result = extractionSchema.safeParse(candidate);
                    if (!result.success) {
                        lastError = result.error.message;
                        if (!schemaRetried) {
                            schemaRetried = true;
                            continue;
                        }
                        break;
                    }
                    const ungrounded = result.data.findings.find(
                        (item) => !segment.text.includes(item.verbatim),
                    );
                    if (ungrounded) {
                        lastError = `verbatim finding does not appear in the source segment: ${ungrounded.verbatim}`;
                        if (!schemaRetried) {
                            schemaRetried = true;
                            continue;
                        }
                        break;
                    }
                    parsed = result.data;
                    break;
                } catch (error) {
                    lastError = error instanceof Error ? error.message : String(error);
                    if (!schemaRetried) {
                        schemaRetried = true;
                        continue;
                    }
                    break;
                }
            }
            if (!parsed) {
                findings.push(
                    ...heuristicFindings({
                        researchId: input.researchId,
                        analysisVersion: input.analysisVersion,
                        run: input.run,
                        segment,
                        segmentIndex,
                        firstSequence: seq + 1,
                    }),
                );
                throw new FindingExtractionError(
                    `Finding extraction failed for ${input.run.id}, segment ${segmentIndex + 1}: ${lastError}`,
                    truncationRetried,
                    findings,
                );
            }
            for (const item of parsed.findings) {
                const sourceAt = segment.text.indexOf(item.verbatim);
                seq++;
                findings.push({
                    id: `${input.researchId}:${input.run.id}:${seq}`,
                    researchId: input.researchId,
                    analysisVersion: input.analysisVersion,
                    runId: input.run.id,
                    sequence: input.run.sequence * 100000 + seq,
                    verbatim: item.verbatim,
                    normalized: item.normalized.trim().toLocaleLowerCase(),
                    category: item.category as StochasticFindingCategory,
                    qualifiers: item.qualifiers,
                    sourceSegment: segmentIndex,
                    sourceStart: segment.start + sourceAt,
                    sourceEnd: segment.start + sourceAt + item.verbatim.length,
                    heuristic: false,
                    createdAt: Date.now(),
                });
            }
        }
        return findings;
    }
}
