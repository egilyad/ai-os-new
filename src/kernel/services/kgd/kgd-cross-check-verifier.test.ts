import { describe, expect, it, vi } from 'vitest';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import { attachKgdContradictions, KgdCrossCheckError, KgdCrossCheckVerifier } from './kgd-cross-check-verifier';

function service(payload: unknown): ILLMClientService {
  return { chat: async () => ({ content: JSON.stringify(payload), latency: 1, tokens: 10 }) } as unknown as ILLMClientService;
}
const claims = [
  { claimId: 'a', topicId: 'memory', dimension: 'architecture', text: 'The store is append-only.', sourceId: 's1', confidence: 0.9 },
  { claimId: 'b', topicId: 'memory', dimension: 'architecture', text: 'The store allows in-place mutation.', sourceId: 's2', confidence: 0.9 },
  { claimId: 'c', topicId: 'agents', dimension: 'runtime', text: 'Agents have lifecycle states.', sourceId: 's3', confidence: 0.8 },
];

describe('KgdCrossCheckVerifier', () => {
  it('compares only claims in the same topic/dimension and retains model rationale', async () => {
    const verifier = new KgdCrossCheckVerifier(service({ assessments: [{
      leftClaimId: 'a', rightClaimId: 'b', relation: 'contradicts',
      rationale: 'Append-only storage conflicts with in-place mutation for the same store.', confidence: 0.91,
    }] }), { now: () => '2026-12-21T12:30:00.000Z', createId: () => 'assessment-1' });
    const result = await verifier.verify({ claims, provider: 'mock', model: 'm1' });
    expect(result.assessments).toEqual([expect.objectContaining({
      assessmentId: 'assessment-1', relation: 'contradicts', confidence: 0.91,
      leftClaimId: 'a', rightClaimId: 'b', provider: 'mock', model: 'm1',
    })]);
  });

  it('rejects fabricated claim pairs and malformed responses', async () => {
    const verifier = new KgdCrossCheckVerifier(service({ assessments: [{
      leftClaimId: 'a', rightClaimId: 'c', relation: 'contradicts', rationale: 'No.', confidence: 0.9,
    }] }));
    await expect(verifier.verify({ claims, provider: 'mock', model: 'm1' }))
      .rejects.toBeInstanceOf(KgdCrossCheckError);

    const malformed = new KgdCrossCheckVerifier(service({ nope: [] }));
    await expect(malformed.verify({ claims, provider: 'mock', model: 'm1' }))
      .rejects.toBeInstanceOf(KgdCrossCheckError);

    const incomplete = new KgdCrossCheckVerifier(service({ assessments: [] }));
    await expect(incomplete.verify({ claims: [claims[0]!, claims[1]!], provider: 'mock', model: 'm1' }))
      .rejects.toThrow(/omitted one or more claim pairs/);
  });

  it('splits large in-cell pair sets into bounded model requests', async () => {
    const chat = vi.fn(async (messages: Array<{ content: string }>) => {
      const serializedPairs = messages[0]?.content.split('CLAIM PAIRS:\\n\\n')[1] ?? '[]';
      const pairs = JSON.parse(serializedPairs) as Array<{ left: { claimId: string }; right: { claimId: string } }>;
      return {
        content: JSON.stringify({ assessments: pairs.map(({ left, right }) => ({
          leftClaimId: left.claimId, rightClaimId: right.claimId,
          relation: 'related', rationale: 'Same cell; no contradiction established.', confidence: 0.8,
        })) }),
        latency: 1, tokens: 10,
      };
    });
    const llm = { chat } as unknown as ILLMClientService;
    const verifier = new KgdCrossCheckVerifier(llm, { now: () => '2026-12-21T12:30:00.000Z' });
    const manyClaims = Array.from({ length: 9 }, (_, index) => ({
      claimId: `claim-${index}`, topicId: 'memory', dimension: 'architecture',
      text: `Claim ${index}`, sourceId: `source-${index}`, confidence: 0.8,
    }));

    const result = await verifier.verify({ claims: manyClaims, provider: 'mock', model: 'm1' });

    expect(chat).toHaveBeenCalledTimes(2);
    expect(result.assessments).toHaveLength(36);
  });

  it('maps only explicit contradiction assessments into symmetric claim references', () => {
    const mapped = attachKgdContradictions(claims, { assessments: [{
      assessmentId: 'x', leftClaimId: 'a', rightClaimId: 'b', relation: 'contradicts',
      rationale: 'Conflicting claims', confidence: 0.9, provider: 'mock', model: 'm1', assessedAt: 'now',
    }], provider: 'mock', model: 'm1', assessedAt: 'now' });
    expect(mapped.find((claim) => claim.claimId === 'a')?.contradictsClaimIds).toEqual(['b']);
    expect(mapped.find((claim) => claim.claimId === 'b')?.contradictsClaimIds).toEqual(['a']);
    expect(mapped.find((claim) => claim.claimId === 'c')?.contradictsClaimIds).toBeUndefined();
  });

  it('returns no assessments without an LLM call when there are no in-cell pairs', async () => {
    const verifier = new KgdCrossCheckVerifier(service({ assessments: [] }));
    const result = await verifier.verify({ claims: [claims[0]!, claims[2]!], provider: 'mock', model: 'm1' });
    expect(result.assessments).toEqual([]);
  });
});
