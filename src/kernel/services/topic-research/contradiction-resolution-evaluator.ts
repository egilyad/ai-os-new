import type { TopicContradiction } from './topic-contradiction-detector';
import type { ClaimVerification } from './topic-evidence-verification';

export type ResolutionOutcome = 'unresolved' | 'scope_difference' | 'resolved';
export interface ResolutionReview {
  readonly contradictionId: string;
  readonly followUpClaimId: string;
  readonly outcome: ResolutionOutcome;
  readonly rationale: string;
  readonly reviewedBy: string;
}
export interface ResolutionEvaluation {
  readonly contradictionId: string;
  readonly outcome: ResolutionOutcome;
  readonly reason: string;
  readonly followUpClaimId?: string;
}
/** A follow-up answer is not a resolution. Only an explicit review can propose
 * closure; this function never mutates the original contradiction or claims. */
export function evaluateContradictionResolution(
  conflict: TopicContradiction,
  followUp: ClaimVerification | undefined,
  review?: ResolutionReview,
): ResolutionEvaluation {
  const base = { contradictionId: conflict.id, ...(followUp ? { followUpClaimId: followUp.claimId } : {}) };
  const unresolved = (reason: string): ResolutionEvaluation => ({ ...base, outcome: 'unresolved', reason });
  if (!followUp) return unresolved('No follow-up verification.');
  if (followUp.claimId === conflict.claimId) return unresolved('Follow-up must be a distinct claim.');
  if (!review) return unresolved('Explicit review required.');
  if (review.contradictionId !== conflict.id || review.followUpClaimId !== followUp.claimId)
    return unresolved('Review does not match this contradiction and follow-up.');
  if (!review.reviewedBy.trim() || !review.rationale.trim()) return unresolved('Review provenance and rationale required.');
  if (followUp.status !== 'supported' || !followUp.assessments.some(a =>
    a.claimId === followUp.claimId && a.relation === 'supports' && a.end > a.start && a.sourceRefId.trim()))
    return unresolved('Follow-up lacks supported evidence.');
  if (followUp.assessments.some(a => a.relation === 'contradicts'))
    return unresolved('Follow-up contains opposing evidence.');
  if (review.outcome !== 'resolved' && review.outcome !== 'scope_difference')
    return unresolved(review.rationale);
  return { ...base, outcome: review.outcome, reason: review.rationale };
}
