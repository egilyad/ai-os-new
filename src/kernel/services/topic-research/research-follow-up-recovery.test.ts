import { describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ResearchFollowUpPersistence, ResearchFollowUpCycleRecord, ResearchFollowUpFinalizationRecord } from '../../contracts/topic-research-follow-up-persistence';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';
import type { ResearchFollowUpCycle } from './research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import { ResearchFollowUpRecoveryService } from './research-follow-up-recovery';

const session = {
  id: 's1', revision: 3, status: 'ready',
  profile: { version: 1, nodes: [{ id: 'p1', title: 'Direction', tags: [] }] },
  grid: { nodes: [{
    id: 'q1', topicId: 't1', profileNodeId: 'p1', dimension: 'evidence', text: 'Research evidence',
    dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending',
    disposition: 'none', priority: 0.5,
  }] },
  answerRevisions: [], sources: [],
} as unknown as TopicResearchSessionRecord;
const coverage = {
  id: 'cov1', sessionId: 's1', cycleNumber: 2, profileVersion: 1, gridVersion: 1,
  calculationVersion: 1, calculatedAt: '2026-12-21T01:00:00Z',
  dimensions: ['evidence'], knownUnknowns: [],
  cells: [{
    id: 'evidence', profileNodeId: 'p1', dimension: 'evidence', state: 'gap',
    questionIds: ['q1'], answerRevisionIds: [], claimIds: [], sourceRefIds: [],
    explanation: 'No evidence', knownUnknowns: [],
  }],
} as unknown as CoverageMatrixSnapshot;
const contradictions = {
  id: 'conflicts', sessionId: 's1', sessionRevision: 3, calculatedAt: '2026-12-21T01:00:00Z',
  cells: [], totals: { open: 0, resolved: 0, scopeDifference: 0 },
} as ContradictionCoverageSnapshot;
const history: ResearchFollowUpReviewHistory = {
  id: 'review-1', sessionId: 's1', sessionRevision: 2, queueId: 'old',
  reviewedAt: '2026-12-21T01:30:00Z', entries: [{
    id: 'review-1:task', taskId: 'research-follow-up:v1:fill_coverage_gap:p1:evidence',
    kind: 'fill_coverage_gap', disposition: 'accepted', executionStatus: 'completed',
    acceptedCriteria: ['evidence_linked'], missingCriteria: [], answerRevisionIds: [],
    sourceIds: [], resolutionHistoryEntryIds: [], detail: 'Accepted', reviewedAt: '2026-12-21T01:30:00Z',
  }],
};
const oldCycle = (revision = 2, sequence = 1): ResearchFollowUpCycleRecord => {
  const cycle = {
    id: 'old-cycle', sessionId: 's1', sessionRevision: revision, calculatedAt: '2026-12-21T01:00:00Z',
    freshQueue: { id: 'old-queue', sessionId: 's1', sessionRevision: revision, calculatedAt: '2026-12-21T01:00:00Z', tasks: [] },
    feedback: {}, plan: { id: 'old-plan', queueId: 'old-queue', sessionId: 's1', sessionRevision: revision },
  } as unknown as ResearchFollowUpCycle;
  return { id: cycle.id, sessionId: 's1', sessionRevision: revision, sequence, calculatedAt: cycle.calculatedAt, cycle };
};
function setup(histories: readonly ResearchFollowUpReviewHistory[] = [], cycles: readonly ResearchFollowUpCycleRecord[] = [], finalizations: readonly ResearchFollowUpFinalizationRecord[] = []) {
  const persistence: ResearchFollowUpPersistence = {
    appendReviewHistory: vi.fn(), listReviewHistories: vi.fn(async () => histories),
    appendCycle: vi.fn(), listCycles: vi.fn(async () => cycles),
    appendFinalization: vi.fn(), listFinalizations: vi.fn(async () => finalizations),
  };
  return { persistence, service: new ResearchFollowUpRecoveryService(persistence) };
}

describe('ResearchFollowUpRecoveryService', () => {
  it('starts a fresh cycle when no persisted history exists', async () => {
    const { service } = setup();
    const result = await service.recover({ session, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' });
    expect(result.status).toBe('fresh');
    expect(result.expectedNextSequence).toBe(0);
    expect(result.finalizations).toEqual([]);
    expect(result.cycle.sessionRevision).toBe(3);
  });

  it('replays review history and rebuilds a plan instead of reusing the persisted snapshot', async () => {
    const snapshot = oldCycle(3, 1);
    const { service, persistence } = setup([history], [snapshot]);
    const result = await service.recover({ session, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' });
    expect(result.status).toBe('replayed');
    expect(result.latestPersistedCycle).toBe(snapshot);
    expect(result.expectedNextSequence).toBe(1);
    expect(result.cycle).not.toBe(snapshot.cycle);
    expect(result.cycle.feedback.retryTaskIds).toContain('research-follow-up:v1:fill_coverage_gap:p1:evidence');
    expect(persistence.appendCycle).not.toHaveBeenCalled();
  });

  it('rebuilds when the latest persisted snapshot belongs to an older revision', async () => {
    const { service } = setup([], [oldCycle(2, 1)]);
    const result = await service.recover({ session, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' });
    expect(result.status).toBe('rebuilt');
    expect(result.cycle.sessionRevision).toBe(3);
  });

  it('rejects future or foreign review history and stale contradiction coverage', async () => {
    const { service: future } = setup([{ ...history, sessionRevision: 4 }]);
    await expect(future.recover({ session, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' })).rejects.toThrow(/invalid/);
    const { service: stale } = setup();
    await expect(stale.recover({
      session, coverage, contradictions: { ...contradictions, sessionRevision: 2 },
      calculatedAt: '2026-12-21T02:00:00Z',
    })).rejects.toThrow(/stale/);
  });

  it('validates finalization history against persisted cycle snapshots and session cycles', async () => {
    const finalization = {
      id: 'final-1', sessionId: 's1', cycleNumber: 2, cycleId: 'old-cycle', planId: 'old-plan', queueId: 'old-queue', sessionRevision: 3, planSessionRevision: 3,
      sequence: 1, status: 'completed', finalizedAt: '2026-12-21T01:45:00Z',
      taskCounts: { total: 0, accepted: 0, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: [], reasons: [],
    } as ResearchFollowUpFinalizationRecord;
    const currentSession = { ...session, cycles: [{ cycleNumber: 2 }] } as unknown as TopicResearchSessionRecord;
    const { service } = setup([], [oldCycle(3, 1)], [finalization]);
    const result = await service.recover({ session: currentSession, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' });
    expect(result.finalizations).toEqual([finalization]);
    const { service: invalid } = setup([], [oldCycle(3, 1)], [{ ...finalization, cycleId: 'missing-cycle' }]);
    await expect(invalid.recover({ session: currentSession, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' }))
      .rejects.toThrow(/finalization/);
  });

  it('rejects a finalization timestamp earlier than its persisted cycle snapshot', async () => {
    const finalization = {
      id: 'final-1', sessionId: 's1', cycleNumber: 2, cycleId: 'old-cycle', planId: 'old-plan', queueId: 'old-queue',
      sessionRevision: 3, planSessionRevision: 3, sequence: 1, status: 'completed',
      finalizedAt: '2026-12-21T00:59:59Z',
      taskCounts: { total: 0, accepted: 0, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: [], reasons: [],
    } as ResearchFollowUpFinalizationRecord;
    const currentSession = { ...session, cycles: [{ cycleNumber: 2 }] } as unknown as TopicResearchSessionRecord;
    const { service } = setup([], [oldCycle(3, 1)], [finalization]);
    await expect(service.recover({
      session: currentSession, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z',
    })).rejects.toThrow(/finalization/);
  });

  it('rejects finalization records whose cycle numbers move backwards', async () => {
    const first = {
      id: 'final-3', sessionId: 's1', cycleNumber: 3, cycleId: 'cycle-3', planId: 'old-plan',
      queueId: 'old-queue', sessionRevision: 3, planSessionRevision: 3, sequence: 1,
      status: 'completed', finalizedAt: '2026-12-21T01:45:00Z',
      taskCounts: { total: 0, accepted: 0, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: [], reasons: [],
    } as ResearchFollowUpFinalizationRecord;
    const second = { ...first, id: 'final-2', cycleNumber: 2, cycleId: 'cycle-2', sequence: 2 };
    const secondCycle = oldCycle(3, 2);
    const cycle2 = { ...secondCycle, id: 'cycle-2', cycle: { ...secondCycle.cycle, id: 'cycle-2' } };
    const currentSession = {
      ...session, cycles: [{ cycleNumber: 2 }, { cycleNumber: 3 }],
    } as unknown as TopicResearchSessionRecord;
    const { service } = setup([], [oldCycle(3, 1), cycle2], [first, second]);
    await expect(service.recover({
      session: currentSession, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z',
    })).rejects.toThrow(/finalization/);
  });

  it('rejects duplicate or non-monotonic cycle sequences', async () => {
    const { service } = setup([], [oldCycle(2, 1), oldCycle(3, 1)]);
    await expect(service.recover({ session, coverage, contradictions, calculatedAt: '2026-12-21T02:00:00Z' }))
      .rejects.toThrow(/unordered/);
  });
});
