import { describe, expect, it } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';
import { prioritizeResearchFollowUps } from './research-follow-up-prioritizer';

const session = {
  id: 'session-a', title: 'Research', status: 'ready', revision: 3,
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-03T00:00:00Z',
  profile: { version: 1, nodes: [{ id: 'p1', title: 'Architecture', tags: [] }], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' },
  grid: { id: 'g1', topicTitle: 'Research', dimensions: ['architecture'], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z',
    nodes: [{ id: 'q1', topicId: 't1', profileNodeId: 'p1', dimension: 'architecture', text: 'How?', dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 0.5 }] },
  answerRevisions: [{ id: 'a1', questionId: 'q1', revision: 1, epistemicStatus: 'answered_unverified', content: 'Answer',
    claimIds: [], claimSourceLinks: [], sourceRefIds: ['s1', 's2'], depthLevel: 1, perspectiveTags: [], implementationEvidenceIds: [],
    unresolvedContradictionIds: ['c-open', 'c-resolved'], crossCheckRecorded: false, knownUnknowns: ['Mobile behavior'],
    createdAt: '2026-12-02T00:00:00Z', createdBy: 'agent' }],
  sources: [
    { id: 's1', uri: 'https://a.test', title: 'A', originClusterId: 'publisher-x', publicationDate: '2026-01-01', retrievedAt: '2026-12-02T00:00:00Z' },
    { id: 's2', uri: 'https://b.test', title: 'B', originClusterId: 'publisher-x', publicationDate: '2026-01-02', retrievedAt: '2026-12-02T00:00:00Z' },
  ],
  coverageSnapshots: [], cycles: [],
} as unknown as TopicResearchSessionRecord;
const coverage = {
  id: 'coverage', sessionId: 'session-a', cycleNumber: 1, profileVersion: 1, gridVersion: 1,
  calculationVersion: 1, calculatedAt: '2026-12-03T00:00:00Z',
  dimensions: ['evidence', 'source', 'temporal', 'depth', 'uncertainty'],
  knownUnknowns: ['Mobile behavior'],
  cells: [
    { id: 'evidence', profileNodeId: 'p1', dimension: 'evidence', state: 'gap', questionIds: ['q1'], answerRevisionIds: ['a1'], claimIds: [], sourceRefIds: ['s1', 's2'], explanation: 'No claim links', knownUnknowns: [] },
    { id: 'source', profileNodeId: 'p1', dimension: 'source', state: 'partial', questionIds: ['q1'], answerRevisionIds: ['a1'], claimIds: [], sourceRefIds: ['s1', 's2'], explanation: 'One cluster', knownUnknowns: [] },
    { id: 'temporal', profileNodeId: 'p1', dimension: 'temporal', state: 'stale', questionIds: ['q1'], answerRevisionIds: ['a1'], claimIds: [], sourceRefIds: ['s1', 's2'], explanation: 'Old sources', knownUnknowns: [] },
  ],
} as unknown as CoverageMatrixSnapshot;
const contradictions = {
  id: 'contradictions', sessionId: 'session-a', sessionRevision: 3, calculatedAt: '2026-12-03T00:00:00Z',
  cells: [{ profileNodeId: 'p1', questionIds: ['q1'], openIds: ['c-open'], resolvedIds: ['c-resolved'], scopeDifferenceIds: [], state: 'open', priority: 0.8, explanation: 'One open' }],
  totals: { open: 1, resolved: 1, scopeDifference: 0 },
} as ContradictionCoverageSnapshot;

describe('research follow-up prioritizer', () => {
  it('ranks independent actionable signals and does not create tasks for resolved conflicts', () => {
    const queue = prioritizeResearchFollowUps({ session, coverage, contradictions, calculatedAt: '2026-12-04T00:00:00Z' });
    expect(queue.tasks.map(task => task.kind)).toEqual([
      'resolve_contradiction', 'improve_source_independence', 'fill_coverage_gap',
      'refresh_stale_sources', 'investigate_known_unknown',
    ]);
    expect(queue.tasks.some(task => task.contradictionIds.includes('c-resolved'))).toBe(false);
    expect(queue.tasks.find(task => task.kind === 'improve_source_independence')?.signals).toContain('single_origin_cluster');
    expect(queue.tasks.find(task => task.kind === 'improve_source_independence')?.sourceIds).toEqual(['s1', 's2']);
  });
  it('is deterministic and rejects stale contradiction snapshots', () => {
    const first = prioritizeResearchFollowUps({ session, coverage, contradictions, calculatedAt: '2026-12-04T00:00:00Z' });
    const second = prioritizeResearchFollowUps({ session, coverage, contradictions, calculatedAt: '2026-12-04T00:00:00Z' });
    expect(second).toEqual(first);
    expect(() => prioritizeResearchFollowUps({
      session, coverage, contradictions: { ...contradictions, sessionRevision: 2 }, calculatedAt: '2026-12-04T00:00:00Z',
    })).toThrow(/stale/);
  });
});
