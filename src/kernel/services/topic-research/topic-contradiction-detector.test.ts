import { describe, expect, it } from 'vitest';
import { detectTopicContradictions } from './topic-contradiction-detector';
import type { ClaimVerification, EvidenceAssessment } from './topic-evidence-verification';
const claim = { id: 'c1', text: 'X works in version 1.' };
const a: EvidenceAssessment = { claimId: 'c1', sourceRefId: 's1', start: 0, end: 5, relation: 'supports', rationale: 'yes' };
const b: EvidenceAssessment = { ...a, sourceRefId: 's2', relation: 'contradicts', rationale: 'no' };
const conflict: ClaimVerification = { claimId: 'c1', status: 'conflicting', assessments: [a, b] };
describe('contradiction detection', () => {
  it('records both sides and a follow-up without resolving the conflict', () => {
    const result = detectTopicContradictions([conflict], [claim]);
    expect(result).toHaveLength(1);
    expect(result[0]?.status).toBe('open');
    expect(result[0]?.supporting[0]?.sourceRefId).toBe('s1');
    expect(result[0]?.opposing[0]?.sourceRefId).toBe('s2');
    expect(result[0]?.followUpQuestion).toContain(claim.text);
  });
  it('does not invent conflicts from a single side or unrelated claims', () => {
    expect(detectTopicContradictions([{ ...conflict, status: 'supported' }], [claim])).toEqual([]);
    expect(detectTopicContradictions([{ ...conflict, assessments: [a, { ...b, claimId: 'c2' }] }], [claim])).toEqual([]);
  });
  it('rejects unknown conflicting claims', () => {
    expect(() => detectTopicContradictions([conflict], [])).toThrow('Unknown claim');
  });
});
