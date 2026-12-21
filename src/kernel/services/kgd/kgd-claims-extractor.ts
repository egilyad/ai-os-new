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
  constructor(message: string, readonly sourceId: string) {
    super(message);
    this.name = 'KgdClaimsExtractionError';
  }
}

/**
 * Extracts only claims that can be located verbatim in the immutable source text.
 * This service deliberately has no heuristic fallback: invalid model output is an error.
 */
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
      const prompt = [
        'Extract atomic claims from the source text below.',
        'Do not infer facts or add information not stated by the source.',
        'Keep hypotheses, interpretations, recommendations and questions in their own categories.',
        'For every claim return an exact verbatim quote and its zero-based UTF-16 startOffset/endOffset in the supplied source text.',
        'Offsets must satisfy sourceText.slice(startOffset, endOffset) === quote.',
        'Choose topicId and dimension only from the supplied allowed lists.',
        'Return JSON only: {"claims":[{"text":"...","normalizedText":"...","category":"fact|observation|hypothesis|interpretation|recommendation|limitation|question|other","qualifiers":null,"quote":"...","startOffset":0,"endOffset":1,"topicId":"...","dimension":"...","confidence":0.0}]}.',
        `Allowed topicIds: ${JSON.stringify(input.topicIds)}`,
        `Allowed dimensions: ${JSON.stringify(input.dimensions)}`,
        'SOURCE TEXT:',
        source.text,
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
          cacheScope: { sessionId: `kgd:${source.sourceId}:extract:${attempt}`, role: 'kgd-claims-extraction' },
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
            claim.endOffset > source.text.length ||
            source.text.slice(claim.startOffset, claim.endOffset) !== claim.quote
          );
          if (invalid) {
            lastError = 'A claim has an unknown topic/dimension or its quote/offsets do not exactly match the source.';
            continue;
          }
          parsed = validated.data;
          break;
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
        }
      }
      if (!parsed) throw new KgdClaimsExtractionError(lastError, source.sourceId);

      for (const claim of parsed.claims) {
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
            startOffset: claim.startOffset,
            endOffset: claim.endOffset,
            ...(source.version ? { sourceVersion: source.version } : {}),
            ...(source.contentHash ? { sourceHash: source.contentHash } : {}),
          },
          extraction: { provider: input.provider, model: input.model, extractedAt },
        });
      }
    }

    return { claims, provider: input.provider, model: input.model, extractedAt };
  }
}
