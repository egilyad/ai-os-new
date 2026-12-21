import { z } from 'zod';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type {
  ExtractedClaim,
  KgdClaimAssessment,
  KgdClaimsExtractionResult,
  KgdCrossCheckResult,
} from '../../contracts/kgd';

const relationSchema = z.enum(['supports', 'contradicts', 'related', 'insufficient_evidence']);
const responseSchema = z.object({
  assessments: z.array(z.object({
    leftClaimId: z.string().min(1),
    rightClaimId: z.string().min(1),
    relation: relationSchema,
    rationale: z.string().trim().min(1),
    confidence: z.number().min(0).max(1),
  }).strict()),
}).strict();

type VerifiableClaim = ExtractedClaim & Partial<KgdClaimsExtractionResult['claims'][number]>;

export class KgdCrossCheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KgdCrossCheckError';
  }
}

/**
 * Model-assisted relation assessment. It classifies relationships, not truth.
 * Only claims in the same topic/dimension cell are compared.
 */
export class KgdCrossCheckVerifier {
  constructor(
    private readonly llm: ILLMClientService,
    private readonly options: { now?: () => string; createId?: () => string } = {},
  ) {}

  async verify(input: {
    readonly claims: readonly VerifiableClaim[];
    readonly provider: string;
    readonly model: string;
  }): Promise<KgdCrossCheckResult> {
    if (!input.provider.trim() || !input.model.trim()) {
      throw new Error('KGD cross-check requires an explicit provider and model.');
    }
    const ids = new Set<string>();
    for (const claim of input.claims) {
      if (!claim.claimId.trim() || ids.has(claim.claimId)) {
        throw new Error('KGD cross-check claim IDs must be non-empty and unique.');
      }
      ids.add(claim.claimId);
    }
    const pairs: Array<{ left: VerifiableClaim; right: VerifiableClaim }> = [];
    for (let i = 0; i < input.claims.length; i++) {
      for (let j = i + 1; j < input.claims.length; j++) {
        const left = input.claims[i]!;
        const right = input.claims[j]!;
        if (left.topicId === right.topicId && left.dimension === right.dimension) pairs.push({ left, right });
      }
    }
    const assessedAt = (this.options.now ?? (() => new Date().toISOString()))();
    if (!pairs.length) return { assessments: [], provider: input.provider, model: input.model, assessedAt };

    const createId = this.options.createId ?? (() => globalThis.crypto.randomUUID());
    const assessments: KgdClaimAssessment[] = [];
    const seen = new Set<string>();
    const batchSize = 24;

    for (let offset = 0; offset < pairs.length; offset += batchSize) {
      const batch = pairs.slice(offset, offset + batchSize);
      const prompt = [
        'Assess the relationship between each pair of claims, not whether either claim is ultimately true.',
        'supports: one claim provides evidence or a compatible statement for the other.',
        'contradicts: both cannot reasonably be true under the same scope, time and conditions.',
        'related: same subject or context but neither support nor contradiction is established.',
        'insufficient_evidence: the supplied text is too limited to decide.',
        'Do not label mere difference, omission, or semantic distance as contradiction.',
        'Use only the exact claim IDs supplied. Give a concise rationale and confidence.',
        'Return JSON only: {"assessments":[{"leftClaimId":"...","rightClaimId":"...","relation":"supports|contradicts|related|insufficient_evidence","rationale":"...","confidence":0.0}]}',
        'CLAIM PAIRS:',
        JSON.stringify(batch.map(({ left, right }) => ({
          left: { claimId: left.claimId, text: left.text, category: left.category, qualifiers: left.qualifiers, evidence: left.evidence },
          right: { claimId: right.claimId, text: right.text, category: right.category, qualifiers: right.qualifiers, evidence: right.evidence },
        }))),
      ].join('\n\n');

      const batchIndex = Math.floor(offset / batchSize);
      const response = await this.llm.chat([{ role: 'user', content: prompt }], {
        provider: input.provider,
        model: input.model,
        temperature: 0,
        maxTokens: 8192,
        priority: 'low',
        responseFormat: { type: 'json_object' },
        cacheScope: { sessionId: `kgd:cross-check:${assessedAt}:${batchIndex}`, role: 'kgd-cross-check' },
      });

      let parsed: z.infer<typeof responseSchema>;
      try {
        const raw: unknown = JSON.parse(response.content.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
        const result = responseSchema.safeParse(raw);
        if (!result.success) throw new Error(result.error.message);
        parsed = result.data;
      } catch (error) {
        throw new KgdCrossCheckError(error instanceof Error ? error.message : String(error));
      }

      const allowedPairs = new Set(batch.map(({ left, right }) => {
        const [first, second] = [left.claimId, right.claimId].sort();
        return `${first}\u0000${second}`;
      }));
      for (const item of parsed.assessments) {
        const [first, second] = [item.leftClaimId, item.rightClaimId].sort();
        const key = `${first}\u0000${second}`;
        if (!allowedPairs.has(key) || seen.has(key)) {
          throw new KgdCrossCheckError('Cross-check output references an unknown, out-of-scope or duplicate claim pair.');
        }
        seen.add(key);
        assessments.push({
          assessmentId: createId(),
          leftClaimId: item.leftClaimId,
          rightClaimId: item.rightClaimId,
          relation: item.relation,
          rationale: item.rationale,
          confidence: item.confidence,
          provider: input.provider,
          model: input.model,
          assessedAt,
        });
      }
      if ([...allowedPairs].some((pair) => !seen.has(pair))) {
        throw new KgdCrossCheckError('Cross-check output omitted one or more claim pairs.');
      }
    }
    return { assessments, provider: input.provider, model: input.model, assessedAt };
  }
}


/** Applies only explicit contradiction assessments to the existing coverage input shape. */
export function attachKgdContradictions<T extends ExtractedClaim>(
  claims: readonly T[],
  result: KgdCrossCheckResult,
): Array<T & { readonly contradictsClaimIds?: readonly string[] }> {
  const byId = new Map(claims.map((claim) => [claim.claimId, claim]));
  const contradictions = new Map<string, Set<string>>();
  for (const assessment of result.assessments) {
    if (assessment.relation !== 'contradicts') continue;
    const leftClaim = byId.get(assessment.leftClaimId);
    const rightClaim = byId.get(assessment.rightClaimId);
    if (!leftClaim || !rightClaim ||
        leftClaim.topicId !== rightClaim.topicId ||
        leftClaim.dimension !== rightClaim.dimension) {
      throw new KgdCrossCheckError('Cross-check assessment references an unknown or out-of-scope claim pair.');
    }
    const left = contradictions.get(assessment.leftClaimId) ?? new Set<string>();
    left.add(assessment.rightClaimId);
    contradictions.set(assessment.leftClaimId, left);
    const right = contradictions.get(assessment.rightClaimId) ?? new Set<string>();
    right.add(assessment.leftClaimId);
    contradictions.set(assessment.rightClaimId, right);
  }
  return claims.map((claim) => ({
    ...claim,
    ...(contradictions.has(claim.claimId)
      ? { contradictsClaimIds: [...contradictions.get(claim.claimId)!] }
      : {}),
  }));
}
