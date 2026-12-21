import { describe, it, expect } from 'vitest';
import { evaluateContradictionResolution } from './contradiction-resolution-evaluator';
import type { TopicContradiction } from './topic-contradiction-detector';
import type { ClaimVerification } from './topic-evidence-verification';
const conflict: TopicContradiction = { id: 'conflict:c', claimId: 'c', status: 'open',
  supporting: [], opposing: [], followUpQuestion: 'Why?' };
const follow: ClaimVerification = { claimId: 'f', status: 'supported', assessments: [
  { claimId: 'f', sourceRefId: 's', start: 0, end: 10, relation: 'supports', rationale: 'Evidence' }
] };
const review = { contradictionId: 'conflict:c', followUpClaimId: 'f', outcome: 'resolved' as const,
  rationale: 'Reviewed evidence', reviewedBy: 'reviewer' };
describe('contradiction resolution', () => {
  it('does not close on execution alone', () => {
    expect(evaluateContradictionResolution(conflict, follow).outcome).toBe('unresolved');
    expect(conflict.status).toBe('open');
  });
  it('requires matching review and supported evidence', () => {
    expect(evaluateContradictionResolution(conflict, follow, { ...review, followUpClaimId: 'other' }).outcome).toBe('unresolved');
    expect(evaluateContradictionResolution(conflict, { ...follow, assessments: [] }, review).outcome).toBe('unresolved');
    expect(evaluateContradictionResolution(conflict, { ...follow, status: 'conflicting' }, review).outcome).toBe('unresolved');
  });
  it('returns a reviewed proposal without mutating the conflict', () => {
    expect(evaluateContradictionResolution(conflict, follow, review).outcome).toBe('resolved');
    expect(evaluateContradictionResolution(conflict, follow, { ...review, outcome: 'scope_difference' }).outcome).toBe('scope_difference');
    expect(conflict.status).toBe('open');
  });
});
