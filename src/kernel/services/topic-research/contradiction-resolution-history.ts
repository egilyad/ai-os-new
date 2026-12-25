import type { TopicResearchSessionRecord, TopicResearchSessionStore, TopicResolutionHistoryEntry } from '../../contracts/topic-research-persistence';
import { evaluateContradictionResolution, type ResolutionReview } from './contradiction-resolution-evaluator';

export type ResolutionHistoryCommand = {
  readonly sessionId: string; readonly expectedRevision: number; readonly id: string;
  readonly contradictionId: string; readonly at: string; readonly reviewedBy: string;
  readonly reason: string;
} & ({ readonly action: 'reopen' } | {
  readonly action: 'review'; readonly followUpAnswerRevisionId: string;
  readonly review: ResolutionReview;
});

/** Append-only, optimistic-concurrency command. Does not promote answer status
 * or rewrite the original contradiction. Latest entry determines review state. */
export async function appendResolutionHistory(
  store: TopicResearchSessionStore, input: ResolutionHistoryCommand,
): Promise<TopicResearchSessionRecord> {
  const session = await store.get(input.sessionId);
  if (!session || session.revision !== input.expectedRevision) throw new Error('Session revision changed.');
  if (session.status === 'running' || session.runLease) throw new Error('Research is active.');
  if (!input.id.trim() || !input.reviewedBy.trim() || !input.reason.trim()
      || !Number.isFinite(Date.parse(input.at)) || Date.parse(input.at) <= Date.parse(session.updatedAt))
    throw new Error('Invalid review metadata.');
  const history = session.resolutionHistory ?? [];
  if (history.some(e => e.id === input.id)) throw new Error('Duplicate history ID.');
  const conflict = session.answerRevisions.flatMap(a => a.contradictions ?? []).find(c => c.id === input.contradictionId);
  if (!conflict) throw new Error('Unknown contradiction.');
  let entry: TopicResolutionHistoryEntry;
  if (input.action === 'reopen') {
    const latest = [...history].reverse().find(e => e.contradictionId === conflict.id);
    if (!latest || latest.action !== 'review' || latest.outcome === 'unresolved')
      throw new Error('Only a currently reviewed resolution can be reopened.');
    entry = { id: input.id, contradictionId: conflict.id, action: 'reopen', outcome: 'unresolved',
      reason: input.reason, reviewedBy: input.reviewedBy, at: input.at, evidenceRefs: [] };
  } else {
    const answer = session.answerRevisions.find(a => a.id === input.followUpAnswerRevisionId);
    const verification = answer?.evidenceVerifications?.find(v => v.claimId === input.review.followUpClaimId);
    if (!answer || !verification || input.review.reviewedBy !== input.reviewedBy || input.review.rationale !== input.reason)
      throw new Error('Invalid follow-up or review provenance.');
    const result = evaluateContradictionResolution(conflict, verification, input.review);
    if (result.outcome === 'unresolved') throw new Error(result.reason);
    entry = { id: input.id, contradictionId: conflict.id, action: 'review', outcome: result.outcome,
      reason: result.reason, reviewedBy: input.reviewedBy, at: input.at, followUpClaimId: verification.claimId,
      evidenceRefs: verification.assessments.filter(a => a.relation === 'supports').map(a =>
        ({ sourceRefId: a.sourceRefId, start: a.start, end: a.end })) };
  }
  const updated = { ...session, resolutionHistory: [...history, entry], revision: session.revision + 1, updatedAt: input.at };
  await store.saveCheckpoint(updated, session.revision);
  return updated;
}
