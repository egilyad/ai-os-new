import { describe, expect, it, vi } from 'vitest';
import { verifyTopicEvidence, aggregateEvidence, type EvidenceAssessment } from './topic-evidence-verification';
import type { TopicClaimEvidenceMatch } from './topic-claim-evidence-matcher';

const claim = { id: 'c1', text: 'The system supports X.' };
const match: TopicClaimEvidenceMatch = { claimId: 'c1', sourceRefId: 's1', quote: 'supports X',
  status: 'exact_match', start: 0, end: 10, uri: 'https://example.org', retrievedAt: '2026-12-21' };
const assessment: EvidenceAssessment = { claimId: 'c1', sourceRefId: 's1', start: 0, end: 10,
  relation: 'supports', rationale: 'Explicit statement.' };

describe('semantic evidence verification', () => {
  it('aggregates support and contradiction without hiding conflict', () => {
    expect(aggregateEvidence('c1', []).status).toBe('insufficient');
    expect(aggregateEvidence('c1', [assessment]).status).toBe('supported');
    const contrary: EvidenceAssessment = { ...assessment, relation: 'contradicts' };
    expect(aggregateEvidence('c1', [contrary]).status).toBe('contradicted');
    expect(aggregateEvidence('c1', [assessment, contrary]).status).toBe('conflicting');
  });
  it('does not call an assessor without evidence', async () => {
    const assess = vi.fn();
    expect((await verifyTopicEvidence([claim], [], { assess }))[0]?.status).toBe('insufficient');
    expect(assess).not.toHaveBeenCalled();
  });
  it('records omitted evidence as insufficient', async () => {
    const result = await verifyTopicEvidence([claim], [match], { assess: async () => [] });
    expect(result[0]?.status).toBe('insufficient');
    expect(result[0]?.assessments[0]?.rationale).toBe('No assessment returned.');
  });
  it('accepts only linked exact evidence', async () => {
    const result = await verifyTopicEvidence([claim], [match], { assess: async () => [assessment] });
    expect(result[0]?.status).toBe('supported');
    await expect(verifyTopicEvidence([claim], [match], {
      assess: async () => [{ ...assessment, sourceRefId: 'invented' }],
    })).rejects.toThrow('invalid evidence');
    await expect(verifyTopicEvidence([claim], [match], {
      assess: async () => [assessment, assessment],
    })).rejects.toThrow('Duplicate');
  });
  it('rejects unknown claims and duplicate claim IDs', async () => {
    const assessor = { assess: async () => [] };
    await expect(verifyTopicEvidence([claim, claim], [match], assessor)).rejects.toThrow('duplicate claim');
    await expect(verifyTopicEvidence([], [match], assessor)).rejects.toThrow('Unknown claim');
  });
});
