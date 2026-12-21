import { z } from 'zod';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type {
  KgdClaimCategory,
  KgdClaimsExtractionResult,
  KgdSourceDocument,
} from '../../contracts/kgd';

const categorySchema = z.enum([
  'fact', 'observation', 'hypothesis', 'interpretation',
  'recommendation', 'limitation', 'question', 'other',
]);

const responseSchema = z.object({
  claims: z.array(z.object({
    text: z.string().trim().min(1),
    normalizedText: z.string().trim().min(1),
    category: categorySchema,
    qualifiers: z.string().nullable(),
    quote: z.string().min(1),
    startOffset: z.number().int().nonnegative(),
    endOffset: z.number().int().positive(),
    topicId: z.string().trim().min(1),
    dimension: z.string().trim().min(1),
    confidence: z.number().min(0).max(1),
  }).strict()),
}).strict();

export class KgdClaimsExtractionError extends Error {
  constructor(message: string, readonly sourceId: string, readonly chunkIndex: number) {
    super(message);
    this.name = 'KgdClaimsExtractionError';
  }
}

/**
 * Extracts only claims that can be located verbatim in the immutable source text.
 * This service deliberately has no heuristic fallback: invalid model output is an error.
 */
const MAX_CHUNK_CHARS = 10_000;
const CHUNK_OVERLAP_CHARS = 1_200;

function splitSourceText(text: string): Array<{ text: string; startOffset: number }> {
  if (text.length <= MAX_CHUNK_CHARS) return [{ text, startOffset: 0 }];
  const chunks: Array<{ text: string; startOffset: number }> = [];
  const step = MAX_CHUNK_CHARS - CHUNK_OVERLAP_CHARS;
  for (let startOffset = 0; startOffset < text.length; startOffset += step) {
    chunks.push({
      text: text.slice(startOffset, Math.min(text.length, startOffset + MAX_CHUNK_CHARS)),
      startOffset,
    });
  }
  return chunks;
}

export class KgdClaimsExtractor {
  constructor(
    private readonly llm: ILLMClientService,
    private readonly options: { now?: () => string; createId?: () => string } = {},
  ) {}

  async extract(input: {
    readonly sources: readonly KgdSourceDocument[];
    readonly topicIds: readonly string[];
    readonly dimensions: readonly string[];
    readonly provider: string;
    readonly model: string;
  }): Promise<KgdClaimsExtractionResult> {
    if (!input.provider.trim() || !input.model.trim()) {
      throw new Error('KGD extraction requires an explicit provider and model.');
    }
    if (!input.sources.length || !input.topicIds.length || !input.dimensions.length) {
      throw new Error('KGD extraction requires sources, topics and dimensions.');
    }
    const sourceIds = new Set<string>();
    for (const source of input.sources) {
      if (!source.sourceId.trim() || sourceIds.has(source.sourceId)) {
        throw new Error('KGD source IDs must be non-empty and unique.');
      }
      sourceIds.add(source.sourceId);
      if (!source.text.trim()) throw new Error(`KGD source text is empty: ${source.sourceId}`);
    }
    const topicIds = new Set(input.topicIds);
    const dimensions = new Set(input.dimensions);
    const extractedAt = (this.options.now ?? (() => new Date().toISOString()))();
    const createId = this.options.createId ?? (() => globalThis.crypto.randomUUID());
    const claims: KgdClaimsExtractionResult['claims'][number][] = [];

    for (const source of input.sources) {
      const seenClaims = new Set<string>();
      const chunks = splitSourceText(source.text);
      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        const chunk = chunks[chunkIndex]!;
        const prompt = [
          'Extract atomic claims from the source text below.',
          'Do not infer facts or add information not stated by the source.',
          'Keep hypotheses, interpretations, recommendations and questions in their own categories.',
          'For every claim return an exact verbatim quote and its zero-based UTF-16 startOffset/endOffset in the supplied CHUNK text.',
          'Offsets are relative to this chunk, not the full source. The application will translate them to source offsets.',
          'Offsets must satisfy chunkText.slice(startOffset, endOffset) === quote.',
          'Choose topicId and dimension only from the supplied allowed lists.',
          'Return JSON only: {"claims":[{"text":"...","normalizedText":"...","category":"fact|observation|hypothesis|interpretation|recommendation|limitation|question|other","qualifiers":null,"quote":"...","startOffset":0,"endOffset":1,"topicId":"...","dimension":"...","confidence":0.0}]}.',
          `Allowed topicIds: ${JSON.stringify(input.topicIds)}`,
          `Allowed dimensions: ${JSON.stringify(input.dimensions)}`,
          'SOURCE CHUNK TEXT:',
          chunk.text,
        ].join('\n\n');

        let parsed: z.infer<typeof responseSchema> | null = null;
        let lastError = 'No valid structured response.';
        for (let attempt = 0; attempt < 2; attempt++) {
          const response = await this.llm.chat([{
            role: 'user',
            content: attempt === 0 ? prompt : `${prompt}\n\nCorrect the previous output. Validation error: ${lastError}`,
          }], {
            provider: input.provider,
            model: input.model,
            temperature: 0,
            maxTokens: 8192,
            priority: 'low',
            responseFormat: { type: 'json_object' },
            cacheScope: { sessionId: `kgd:${source.sourceId}:extract:chunk:${chunkIndex}:attempt:${attempt}`, role: 'kgd-claims-extraction' },
          });
          try {
            const candidate: unknown = JSON.parse(response.content.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
            const validated = responseSchema.safeParse(candidate);
            if (!validated.success) {
              lastError = validated.error.message;
              continue;
            }
            const invalid = validated.data.claims.find((claim) =>
              !topicIds.has(claim.topicId) ||
              !dimensions.has(claim.dimension) ||
              claim.endOffset <= claim.startOffset ||
              claim.endOffset > chunk.text.length ||
              chunk.text.slice(claim.startOffset, claim.endOffset) !== claim.quote
            );
            if (invalid) {
              lastError = 'A claim has an unknown topic/dimension or its quote/offsets do not exactly match the supplied chunk.';
              continue;
            }
            parsed = validated.data;
            break;
          } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
          }
        }
        if (!parsed) throw new KgdClaimsExtractionError(
          `KGD extraction failed for source ${source.sourceId}, chunk ${chunkIndex + 1}/${chunks.length}: ${lastError}`,
          source.sourceId,
          chunkIndex,
        );

        for (const claim of parsed.claims) {
          const startOffset = chunk.startOffset + claim.startOffset;
          const endOffset = chunk.startOffset + claim.endOffset;
          const dedupeKey = `${startOffset}:${endOffset}:${claim.normalizedText}`;
          if (seenClaims.has(dedupeKey)) continue;
          seenClaims.add(dedupeKey);
          claims.push({
            claimId: createId(),
            topicId: claim.topicId,
            dimension: claim.dimension,
            text: claim.text,
            sourceId: source.sourceId,
            confidence: claim.confidence,
            category: claim.category as KgdClaimCategory,
            normalizedText: claim.normalizedText,
            qualifiers: claim.qualifiers,
            evidence: {
              quote: claim.quote,
              startOffset,
              endOffset,
              ...(source.version ? { sourceVersion: source.version } : {}),
              ...(source.contentHash ? { sourceHash: source.contentHash } : {}),
            },
            extraction: { provider: input.provider, model: input.model, extractedAt },
          });
        }
      }
    }
    return { claims, provider: input.provider, model: input.model, extractedAt };
  }
}
