import { describe, it, expect } from 'vitest';
import { buildContradictionCoverage } from './contradiction-coverage-matrix';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
const base = {
  id: 's', title: 't', status: 'ready', revision: 4, createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-04T00:00:00Z',
  profile: { version: 1, nodes: [{ id: 'p1', title: 'A', tags: [] }, { id: 'p2', title: 'B', tags: [] }],
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  grid: { id: 'g', topicTitle: 't', nodes: [
    { id: 'q1', topicId: 't', profileNodeId: 'p1', dimension: 'x', text: 'Q1', dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 1 },
    { id: 'q2', topicId: 't', profileNodeId: 'p2', dimension: 'x', text: 'Q2', dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 1 },
  ], dimensions: ['x'], createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
  answerRevisions: [
    { id: 'a1', questionId: 'q1', contradictions: [{ id: 'c1', claimId: 'cl1', status: 'open', supporting: [], opposing: [], followUpQuestion: '?' }] },
    { id: 'a2', questionId: 'q2', contradictions: [{ id: 'c2', claimId: 'cl2', status: 'open', supporting: [], opposing: [], followUpQuestion: '?' }] },
  ],
  sources: [], coverageSnapshots: [], cycles: [],
} as unknown as TopicResearchSessionRecord;
describe('contradiction coverage matrix', () => {
  it('groups distinct conflict IDs by profile direction, not source URL count', () => {
    const result = buildContradictionCoverage(base, '2026-01-05T00:00:00Z');
    expect(result.totals).toEqual({ open: 2, resolved: 0, scopeDifference: 0 });
    expect(result.cells[0]).toMatchObject({ profileNodeId: 'p1', state: 'open', openIds: ['c1'] });
    expect(result.cells[0].priority).toBeGreaterThan(0);
    expect(result.cells[1].state).toBe('open');
  });
  it('uses latest review state and retains resolved/scope counts separately', () => {
    const session = { ...base, resolutionHistory: [
      { id: 'r1', contradictionId: 'c1', action: 'review', outcome: 'resolved', reason: 'done', reviewedBy: 'r', at: '2026-01-02T00:00:00Z', evidenceRefs: [] },
      { id: 'r2', contradictionId: 'c2', action: 'review', outcome: 'scope_difference', reason: 'scope', reviewedBy: 'r', at: '2026-01-03T00:00:00Z', evidenceRefs: [] },
    ] } as TopicResearchSessionRecord;
    const result = buildContradictionCoverage(session, '2026-01-05T00:00:00Z');
    expect(result.totals).toEqual({ open: 0, resolved: 1, scopeDifference: 1 });
    expect(result.cells.map(c => c.state)).toEqual(['clear', 'clear']);
  });
  it('reflects reopening as open without mutating answer revisions', () => {
    const session = { ...base, resolutionHistory: [
      { id: 'r1', contradictionId: 'c1', action: 'review', outcome: 'resolved', reason: 'done', reviewedBy: 'r', at: '2026-01-02T00:00:00Z', evidenceRefs: [] },
      { id: 'r2', contradictionId: 'c1', action: 'reopen', outcome: 'unresolved', reason: 'new conflict', reviewedBy: 'r', at: '2026-01-03T00:00:00Z', evidenceRefs: [] },
    ] } as TopicResearchSessionRecord;
    const result = buildContradictionCoverage(session, '2026-01-05T00:00:00Z');
    expect(result.cells[0].openIds).toEqual(['c1']);
    expect((session.answerRevisions[0].contradictions ?? [])[0].status).toBe('open');
  });
});
