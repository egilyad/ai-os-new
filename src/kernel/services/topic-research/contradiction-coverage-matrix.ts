import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import { projectSessionContradictions } from './contradiction-state-projection';

export interface ContradictionCoverageCell {
  readonly profileNodeId: string;
  readonly questionIds: readonly string[];
  readonly openIds: readonly string[];
  readonly resolvedIds: readonly string[];
  readonly scopeDifferenceIds: readonly string[];
  readonly state: 'clear' | 'open' | 'mixed';
  readonly priority: number;
  readonly explanation: string;
}
export interface ContradictionCoverageSnapshot {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  readonly calculatedAt: string;
  readonly cells: readonly ContradictionCoverageCell[];
  readonly totals: { readonly open: number; readonly resolved: number; readonly scopeDifference: number };
}
/** Counts contradiction identities, never URLs or source rows. Latest append-only
 * review state is projected; this view never changes epistemic answer status. */
export function buildContradictionCoverage(
  session: TopicResearchSessionRecord, calculatedAt: string,
): ContradictionCoverageSnapshot {
  if (!Number.isFinite(Date.parse(calculatedAt))) throw new Error('Invalid contradiction coverage timestamp.');
  const questions = new Map(session.grid.nodes.map(q => [q.id, q]));
  const byProfile = new Map<string, { questionIds: Set<string>; open: Set<string>; resolved: Set<string>; scope: Set<string> }>();
  const projections = projectSessionContradictions(session);
  const conflicts = new Map(session.answerRevisions.flatMap(answer =>
    (answer.contradictions ?? []).map(conflict => [conflict.id, { conflict, answer }] as const)));
  for (const state of projections) {
    const item = conflicts.get(state.contradictionId);
    const question = item && questions.get(item.answer.questionId);
    if (!item || !question?.profileNodeId) continue;
    const bucket = byProfile.get(question.profileNodeId) ?? {
      questionIds: new Set<string>(), open: new Set<string>(), resolved: new Set<string>(), scope: new Set<string>(),
    };
    bucket.questionIds.add(question.id);
    if (state.state === 'open') bucket.open.add(state.contradictionId);
    else if (state.state === 'resolved') bucket.resolved.add(state.contradictionId);
    else bucket.scope.add(state.contradictionId);
    byProfile.set(question.profileNodeId, bucket);
  }
  const cells = session.profile.nodes.map(profile => {
    const bucket = byProfile.get(profile.id) ?? {
      questionIds: new Set<string>(), open: new Set<string>(), resolved: new Set<string>(), scope: new Set<string>(),
    };
    const openIds = [...bucket.open].sort();
    const resolvedIds = [...bucket.resolved].sort();
    const scopeDifferenceIds = [...bucket.scope].sort();
    const count = openIds.length + resolvedIds.length + scopeDifferenceIds.length;
    const state: ContradictionCoverageCell['state'] = openIds.length === 0 ? 'clear' : resolvedIds.length || scopeDifferenceIds.length ? 'mixed' : 'open';
    const priority = openIds.length ? Math.min(1, 0.5 + Math.log2(openIds.length + 1) * 0.15) : 0;
    return { profileNodeId: profile.id, questionIds: [...bucket.questionIds].sort(), openIds,
      resolvedIds, scopeDifferenceIds, state, priority,
      explanation: openIds.length ? `${openIds.length} open contradiction(s) require follow-up; ${resolvedIds.length} resolved and ${scopeDifferenceIds.length} scope differences retained.`
        : `No open contradictions; ${resolvedIds.length} resolved and ${scopeDifferenceIds.length} scope differences retained.` };
  });
  return { id: `contradiction-coverage:v1:${session.id}:r${session.revision}`, sessionId: session.id,
    sessionRevision: session.revision, calculatedAt, cells,
    totals: { open: cells.reduce((n, c) => n + c.openIds.length, 0),
      resolved: cells.reduce((n, c) => n + c.resolvedIds.length, 0),
      scopeDifference: cells.reduce((n, c) => n + c.scopeDifferenceIds.length, 0) } };
}
