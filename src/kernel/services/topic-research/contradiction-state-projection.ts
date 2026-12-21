import type { TopicResearchSessionRecord, TopicResolutionHistoryEntry } from '../../contracts/topic-research-persistence';
import type { TopicContradiction } from './topic-contradiction-detector';

export interface ContradictionStateProjection {
  readonly contradictionId: string;
  readonly state: 'open' | 'resolved' | 'scope_difference';
  readonly latestHistoryEntryId?: string;
  readonly reason: string;
  readonly evidenceRefs: TopicResolutionHistoryEntry['evidenceRefs'];
}
export function projectContradictionStates(
  contradictions: readonly TopicContradiction[], history: readonly TopicResolutionHistoryEntry[] = [],
): readonly ContradictionStateProjection[] {
  const latest = new Map<string, TopicResolutionHistoryEntry>();
  for (const entry of history) {
    const previous = latest.get(entry.contradictionId);
    if (!previous || Date.parse(entry.at) > Date.parse(previous.at)) latest.set(entry.contradictionId, entry);
  }
  return contradictions.map(conflict => {
    const entry = latest.get(conflict.id);
    if (!entry || entry.action === 'reopen' || entry.outcome === 'unresolved') return {
      contradictionId: conflict.id, state: 'open', ...(entry ? { latestHistoryEntryId: entry.id } : {}),
      reason: entry?.reason ?? 'No resolution review recorded.', evidenceRefs: entry?.evidenceRefs ?? [],
    };
    return { contradictionId: conflict.id, state: entry.outcome, latestHistoryEntryId: entry.id,
      reason: entry.reason, evidenceRefs: entry.evidenceRefs };
  });
}
/** Derive current unresolved IDs without rewriting immutable answer revisions. */
export function projectSessionContradictions(session: TopicResearchSessionRecord): readonly ContradictionStateProjection[] {
  const contradictions = session.answerRevisions.flatMap(answer => answer.contradictions ?? []);
  return projectContradictionStates(contradictions, session.resolutionHistory ?? []);
}
