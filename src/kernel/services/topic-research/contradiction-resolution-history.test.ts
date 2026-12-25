import { describe, it, expect } from 'vitest';
import { appendResolutionHistory } from './contradiction-resolution-history';
import type { TopicResearchSessionRecord, TopicResearchSessionStore } from '../../contracts/topic-research-persistence';

function fixture() {
  const conflict = { id: 'conflict:c', claimId: 'c', status: 'open' as const, supporting: [], opposing: [], followUpQuestion: '?' };
  let session = { id: 's', revision: 1, status: 'ready', updatedAt: '2026-01-01T00:00:00Z',
    answerRevisions: [{ id: 'a', contradictions: [conflict], evidenceVerifications: [{
      claimId: 'f', status: 'supported', assessments: [{ claimId: 'f', sourceRefId: 'src', start: 0, end: 3, relation: 'supports', rationale: 'x' }]
    }] }] } as unknown as TopicResearchSessionRecord;
  const store = { get: async () => session, saveCheckpoint: async (next: TopicResearchSessionRecord, expected: number) => {
    if (session.revision !== expected) throw new Error('conflict');
    session = next;
  } } as unknown as TopicResearchSessionStore;
  return { store, get: () => session };
}
const command = { sessionId: 's', expectedRevision: 1, id: 'r1', contradictionId: 'conflict:c',
  at: '2026-01-02T00:00:00Z', reviewedBy: 'reviewer', reason: 'checked', action: 'review' as const,
  followUpAnswerRevisionId: 'a', review: { contradictionId: 'conflict:c', followUpClaimId: 'f',
    outcome: 'resolved' as const, rationale: 'checked', reviewedBy: 'reviewer' } };
describe('resolution history', () => {
  it('appends review and reopening without changing original evidence', async () => {
    const f = fixture();
    await appendResolutionHistory(f.store, command);
    const next = await appendResolutionHistory(f.store, { sessionId: 's', expectedRevision: 2, id: 'r2',
      contradictionId: 'conflict:c', at: '2026-01-03T00:00:00Z', reviewedBy: 'reviewer', reason: 'new evidence', action: 'reopen' });
    expect(next.resolutionHistory?.map(e => e.outcome)).toEqual(['resolved', 'unresolved']);
    expect(next.answerRevisions[0].contradictions?.[0].status).toBe('open');
    expect(next.resolutionHistory?.[0].evidenceRefs[0].sourceRefId).toBe('src');
  });
  it('rejects repeated reopening after the contradiction is already open', async () => {
    const f = fixture();
    await appendResolutionHistory(f.store, command);
    const reopen = { sessionId: 's', expectedRevision: 2, id: 'r2', contradictionId: 'conflict:c',
      at: '2026-01-03T00:00:00Z', reviewedBy: 'reviewer', reason: 'new evidence', action: 'reopen' as const };
    await appendResolutionHistory(f.store, reopen);
    await expect(appendResolutionHistory(f.store, { ...reopen, expectedRevision: 3, id: 'r3',
      at: '2026-01-04T00:00:00Z' })).rejects.toThrow('Only a currently reviewed resolution can be reopened.');
    expect(f.get().revision).toBe(3);
    expect(f.get().resolutionHistory).toHaveLength(2);
  });
  it('rejects stale revisions and mismatched review provenance', async () => {
    const f = fixture();
    await expect(appendResolutionHistory(f.store, { ...command, expectedRevision: 0 })).rejects.toThrow();
    await expect(appendResolutionHistory(f.store, { ...command, reviewedBy: 'other' })).rejects.toThrow();
    expect(f.get().revision).toBe(1);
  });
});
