import type {
    StochasticResearchRecord,
    StochasticRunRecord,
} from '../kernel/contracts/stochastic-search';
import type { StochasticFindingRecord } from '../kernel/contracts/stochastic-search';
import type {
    StochasticClusterRecord,
    StochasticContradictionRecord,
    StochasticMergeGroupRecord,
    StochasticSimilarityPairRecord,
    StochasticSynthesisRecord,
} from '../kernel/contracts/stochastic-search-analysis';
import { downloadFile } from './chat-export';

function fenceFor(text: string): string {
    const longest = Math.max(0, ...Array.from(text.matchAll(/`+/g), (match) => match[0].length));
    return '`'.repeat(Math.max(3, longest + 1));
}

function date(value: number | undefined): string {
    return value ? new Date(value).toISOString() : '—';
}

export function renderRawResearchMarkdown(
    research: StochasticResearchRecord,
    runs: StochasticRunRecord[],
): string {
    const completed = runs.filter((run) => run.status === 'completed').length;
    const failed = runs.filter((run) => run.status === 'failed').length;
    const sections = [
        `# ${research.title}`,
        '',
        '## Исследование',
        '',
        `- **Вопрос:** ${research.question}`,
        `- **Провайдер:** ${research.provider}`,
        `- **Модель:** ${research.model}`,
        `- **Запланировано запусков:** ${research.runCount}`,
        `- **Параллельность:** ${research.concurrency}`,
        `- **RPM / TPM:** ${research.requestsPerMinute ?? 60} / ${research.tokensPerMinute ?? 60000}`,
        `- **Цена входа / выхода за 1M токенов:** $${research.inputPricePerMillion ?? 0} / $${research.outputPricePerMillion ?? 0}`,
        `- **Цены указаны:** ${date(research.pricingUpdatedAt)}`,
        `- **Температура:** ${research.temperature}`,
        `- **top_p:** ${research.topP ?? 0.95}`,
        `- **Лимит токенов:** ${research.maxTokens}`,
        `- **Статус:** ${research.status}`,
        `- **Создано:** ${date(research.createdAt)}`,
        '',
        '## Сводка запусков',
        '',
        `- **Завершено:** ${completed}`,
        `- **Ошибки:** ${failed}`,
        `- **Ожидают запуска:** ${runs.filter((run) => run.status === 'queued').length}`,
    ];
    for (const run of [...runs].sort((left, right) => left.sequence - right.sequence)) {
        sections.push(
            '',
            `## RUN-${String(run.sequence).padStart(3, '0')}`,
            '',
            `- **Статус:** ${run.status}`,
            `- **Провайдер / модель:** ${run.provider} / ${run.model}`,
            `- **Температура:** ${run.temperature}`,
            `- **top_p:** ${run.topP ?? 0.95}`,
            `- **Попыток:** ${run.attemptCount}`,
            `- **Начало:** ${date(run.startedAt)}`,
            `- **Окончание:** ${date(run.completedAt)}`,
            `- **Длительность:** ${run.latencyMs ?? '—'} мс`,
            `- **Токены:** ${run.tokens ?? '—'}`,
            `- **Входные / выходные токены:** ${run.promptTokens ?? '—'} / ${run.completionTokens ?? '—'}`,
            `- **System fingerprint:** ${run.systemFingerprint ?? '—'}`,
            `- **Причина завершения:** ${run.finishReason ?? '—'}`,
            `- **SHA-256 ответа:** ${run.answerHash ?? '—'}`,
            '',
            '### Исходный запрос',
            '',
            run.prompt,
        );
        if (run.error) sections.push('', '### Ошибка', '', run.error);
        if (run.answer !== undefined) {
            const fence = fenceFor(run.answer);
            sections.push('', '### Оригинальный ответ', '', fence, run.answer, fence);
        }
    }
    return `${sections.join('\n')}\n`;
}

export async function saveMarkdownFile(content: string, filename: string): Promise<void> {
    type SavePicker = {
        createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
        }>;
    };
    type SavePickerWindow = Window & {
        showSaveFilePicker?: (options: {
            suggestedName: string;
            types: Array<{ description: string; accept: Record<string, string[]> }>;
        }) => Promise<SavePicker>;
    };
    const picker = (globalThis.window as SavePickerWindow | undefined)?.showSaveFilePicker;
    if (picker) {
        try {
            const handle = await picker.call(window, {
                suggestedName: filename,
                types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }],
            });
            const stream = await handle.createWritable();
            await stream.write(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
            await stream.close();
            return;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
        }
    }
    downloadFile(content, filename, 'text/markdown;charset=utf-8');
}

function findingAnchor(index: number): string {
    return `F-${String(index).padStart(3, '0')}`;
}
function runAnchor(sequence: number): string {
    return `RUN-${String(sequence).padStart(3, '0')}`;
}

export function renderResearchResultMarkdown(input: {
    research: StochasticResearchRecord;
    runs: StochasticRunRecord[];
    findings: StochasticFindingRecord[];
    mergeGroups: StochasticMergeGroupRecord[];
    contradictions: StochasticContradictionRecord[];
    clusters: StochasticClusterRecord[];
    similarityPairs?: StochasticSimilarityPairRecord[];
    syntheses?: StochasticSynthesisRecord[];
}): string {
    const { research } = input;
    const runs = [...input.runs].sort((a, b) => a.sequence - b.sequence);
    const findings = [...input.findings].sort(
        (a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id),
    );
    const findingNumber = new Map(findings.map((item, index) => [item.id, index + 1]));
    const runById = new Map(runs.map((item) => [item.id, item]));
    const groupByFinding = new Map<string, StochasticMergeGroupRecord>();
    for (const group of input.mergeGroups)
        for (const findingId of group.memberFindingIds) groupByFinding.set(findingId, group);
    const occurrences = (finding: StochasticFindingRecord) =>
        groupByFinding.get(finding.id)?.occurrenceCount ?? 1;
    const sources = (finding: StochasticFindingRecord) => {
        const run = runById.get(finding.runId);
        return run
            ? `[${runAnchor(run.sequence)}](raw_research.md#${runAnchor(run.sequence).toLowerCase()})`
            : runAnchor(0);
    };
    const findingLine = (finding: StochasticFindingRecord) => {
        const number = findingNumber.get(finding.id) ?? 0;
        return `<a id="${findingAnchor(number)}"></a> **${findingAnchor(number)}** ${finding.verbatim}  \nОбнаружено в **${occurrences(finding)} из ${runs.length}** запусков · источник: ${sources(finding)}${finding.qualifiers ? ` · ${finding.qualifiers}` : ''}`;
    };
    const uniqueCount = input.mergeGroups.filter((group) => group.occurrenceCount === 1).length;
    const repeatedCount = input.mergeGroups.filter((group) => group.occurrenceCount > 1).length;
    const potentialContradictions = input.contradictions.filter(
        (item) =>
            item.status === 'potential_contradiction' || item.status === 'confirmed_contradiction',
    );
    const categorySections = [...new Set(findings.map((item) => item.category))]
        .sort()
        .map((category) => {
            const rows = findings.filter((item) => item.category === category);
            return `### ${category}\n\n${rows.map(findingLine).join('\n\n') || '—'}`;
        })
        .join('\n\n');
    const groups = input.mergeGroups
        .filter((group) => group.memberFindingIds.length > 1)
        .sort((a, b) => b.occurrenceCount - a.occurrenceCount || a.id.localeCompare(b.id));
    const runSequences = new Map(runs.map((run) => [run.id, run.sequence]));
    const firstRunByGroup = new Map(
        input.mergeGroups.map((group) => {
            const first = Math.min(
                ...group.memberFindingIds.map(
                    (id) =>
                        runSequences.get(findings.find((item) => item.id === id)?.runId ?? '') ??
                        Infinity,
                ),
            );
            return [group.id, first] as const;
        }),
    );
    let cumulativeGroups = 0;
    const saturation = runs.map((run) => {
        const newGroups = [...firstRunByGroup.values()].filter(
            (sequence) => sequence === run.sequence,
        ).length;
        cumulativeGroups += newGroups;
        return `| ${runAnchor(run.sequence)} | ${newGroups} | ${cumulativeGroups} |`;
    });
    const summary = [
        `- Успешных запусков: ${runs.filter((item) => item.status === 'completed').length} из ${research.runCount}.`,
        `- Сгруппировано находок: ${input.mergeGroups.length}; повторяющихся групп: ${repeatedCount}; единичных: ${uniqueCount}.`,
        `- Возможных противоречий для проверки: ${potentialContradictions.length}.`,
        `- Тематических кластеров: ${input.clusters.length}.`,
    ].join('\n');
    const sections = [
        `# Результаты исследования: ${research.title}`,
        '',
        '## 1. Research Metadata',
        '',
        `- Провайдер / модель: ${research.provider} / ${research.model}`,
        `- Запусков: ${research.runCount}; статус: ${research.status}`,
        `- Версия анализа: ${input.findings[0]?.analysisVersion ?? 1}`,
        '',
        '## 2. Research Question',
        '',
        research.question,
        '',
        '## 3. Executive Summary',
        '',
        summary,
        '',
        '## 4. Unique Findings',
        '',
        input.mergeGroups
            .filter((group) => group.occurrenceCount === 1)
            .flatMap((group) =>
                group.memberFindingIds
                    .map((id) => findings.find((item) => item.id === id))
                    .filter((item): item is StochasticFindingRecord => Boolean(item)),
            )
            .map(findingLine)
            .join('\n\n') || 'Нет находок с единичным подтверждением.',
        '',
        '## 5. Findings by Category',
        '',
        categorySections || 'Находки ещё не извлечены.',
        '',
        '## 6. Repeated Findings',
        '',
        groups
            .map(
                (group) =>
                    `### Обнаружено в ${group.occurrenceCount} из ${runs.length} запусков\n\n${group.verbatimVariants.map((value) => `- ${value}`).join('\n')}\n\nИсточники: ${group.memberFindingIds
                        .map((id) => findings.find((item) => item.id === id))
                        .filter((item): item is StochasticFindingRecord => Boolean(item))
                        .map(sources)
                        .join(', ')}`,
            )
            .join('\n\n') || 'Повторяющиеся группы не найдены.',
        '',
        '## 7. Rare and Unique Findings',
        '',
        findings
            .filter((item) => occurrences(item) === 1)
            .map(findingLine)
            .join('\n\n') || 'Нет.',
        '',
        '## 8. Contradictions',
        '',
        potentialContradictions
            .map((item) => {
                const a = findings.find((f) => f.id === item.leftFindingId);
                const b = findings.find((f) => f.id === item.rightFindingId);
                return `### ${item.status} · ${item.confidence}%\n\n- ${a?.verbatim ?? item.leftFindingId}\n- ${b?.verbatim ?? item.rightFindingId}\n- Вердикт: ${item.verdict}\n- Обоснование: ${item.reason}`;
            })
            .join('\n\n') || 'Возможные противоречия не обнаружены.',
        '',
        '## 9. Alternative Interpretations',
        '',
        input.contradictions
            .filter((item) => item.verdict === 'perspective-difference')
            .map((item) => `${item.reason} (${item.confidence}%)`)
            .join('\n\n') || 'Отдельные альтернативные интерпретации не выделены.',
        '',
        '## 10. Limitations',
        '',
        findings
            .filter((item) => item.category === 'limitation')
            .map(findingLine)
            .join('\n\n') || 'Отдельные ограничения не извлечены.',
        '',
        '## 11. Thematic Clusters',
        '',
        [...input.clusters]
            .sort(
                (a, b) =>
                    b.memberFindingIds.length - a.memberFindingIds.length ||
                    a.id.localeCompare(b.id),
            )
            .map(
                (cluster) =>
                    `### ${cluster.label} (${cluster.memberFindingIds.length})\n\n${cluster.memberFindingIds
                        .map((id) => findings.find((item) => item.id === id))
                        .filter((item): item is StochasticFindingRecord => Boolean(item))
                        .map(findingLine)
                        .join('\n\n')}`,
            )
            .join('\n\n') || 'Кластеры не построены.',
        '',
        '## 12. Saturation Curve',
        '',
        '| Запуск | Новые группы | Всего найдено |',
        '|---|---:|---:|',
        ...saturation,
        '',
        '## 13. Synthesis',
        '',
        input.syntheses?.find((item) => item.sectionId === 'final')?.content ||
            'LLM-синтез не запускался. Сводка выше собрана локально из сохранённых находок.',
        '',
        '## 14. Processing Statistics',
        '',
        `- Всего записей находок: ${findings.length}.`,
        `- С ошибкой извлечения: ${runs.filter((run) => run.extractionStatus === 'failed' || run.extractionStatus === 'truncated').length}.`,
        `- Групп сходства: ${input.mergeGroups.length}.`,
        `- Пар-кандидатов: ${input.similarityPairs?.length ?? 0}.`,
        `- Противоречий: ${input.contradictions.filter((item) => item.verdict === 'contradicting').length}.`,
        `- Неуспешных запусков: ${runs.filter((run) => run.status === 'failed').length}.`,
    ];
    return `${sections.join('\n')}\n`;
}
