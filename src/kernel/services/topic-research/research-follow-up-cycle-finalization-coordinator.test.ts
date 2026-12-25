import { describe, expect, it, vi } from 'vitest';
import type {
  ResearchFollowUpPersistence, ResearchFollowUpCycleRecord, ResearchFollowUpFinalizationRecord,
} from '../../contracts/topic-research-follow-up-persistence';
import type { TopicResearchOperationJournal, TopicResearchOperationRecord } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpCycleLifecycleSnapshot } from './research-follow-up-cycle-execution-lifecycle';
import { ResearchFollowUpCycleFinalizationCoordinator } from './research-follow-up-cycle-finalization-coordinator';

const at = '2026-12-21T19:00:00.000Z';
const snapshot = (status: ResearchFollowUpCycleLifecycleSnapshot['status'] = 'completed'): ResearchFollowUpCycleLifecycleSnapshot => ({
  sessionId: 'session-1', planId: 'plan-1', queueId: 'queue-1', sessionRevision: 5, liveSessionRevision: 5,
  status, updatedAt: at, reviewHistoryIds: [],
  tasks: [{
    taskId: 'task-a', waveIndex: 0, status: 'accepted', attempts: 1,
    retryAssessment: { decision: 'accepted', attempts: 1, maxAttempts: 3, remainingAttempts: 2, reason: 'Accepted.' },
  }],
});
const cycleRecord = {
  id: 'cycle-1', sessionId: 'session-1', sessionRevision: 5, sequence: 1, calculatedAt: at,
  cycle: { id: 'cycle-1', sessionId: 'session-1', sessionRevision: 5, calculatedAt: at, plan: { id: 'plan-1', queueId: 'queue-1' } },
} as unknown as ResearchFollowUpCycleRecord;

function setup(
  existing: readonly ResearchFollowUpFinalizationRecord[] = [],
  operations: readonly TopicResearchOperationRecord[] = [{
    idempotencyKey: 'op-task-a', sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a',
    requestHash: 'hash', status: 'completed', ownerId: 'worker', fencingEpoch: 1, attempts: 1,
    createdAt: at, updatedAt: at, resultRef: 'answer:task-a',
  }],
) {
  const stored: ResearchFollowUpFinalizationRecord[] = [...existing];
  const persistence: ResearchFollowUpPersistence = {
    appendReviewHistory: vi.fn(), listReviewHistories: vi.fn(async () => []),
    appendCycle: vi.fn(), listCycles: vi.fn(async () => [cycleRecord]),
    listFinalizations: vi.fn(async () => stored),
    appendFinalization: vi.fn(async (value, expected, _expectedOperations) => {
      expect(expected).toBe(stored.at(-1)?.sequence ?? 0);
      const record = { ...value, sequence: expected + 1 };
      stored.push(record);
      return record;
    }),
  };
  const journal: TopicResearchOperationJournal = {
    acquire: vi.fn(), saveResult: vi.fn(), complete: vi.fn(), fail: vi.fn(),
    listBySession: vi.fn(async () => operations),
  };
  return { persistence, journal, coordinator: new ResearchFollowUpCycleFinalizationCoordinator(persistence, journal) };
}

describe('ResearchFollowUpCycleFinalizationCoordinator', () => {
  it('persists a terminal completed cycle with task counts and stable identity', async () => {
    const { persistence, coordinator } = setup();
    const result = await coordinator.finalize({
      snapshot: snapshot(), cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    });
    expect(result.sequence).toBe(1);
    expect(result.status).toBe('completed');
    expect(result.taskCounts).toEqual({
      total: 1, accepted: 1, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0,
    });
    expect(persistence.appendFinalization).toHaveBeenCalledTimes(1);
  });

  it('returns the prior immutable record for an identical retry', async () => {
    const first = {
      id: 'research-follow-up-finalization:v1:session-1:c2:cycle-1',
      sessionId: 'session-1', cycleNumber: 2, cycleId: 'cycle-1', planId: 'plan-1', queueId: 'queue-1', sessionRevision: 5, planSessionRevision: 5,
      status: 'completed' as const, finalizedAt: at,
      taskCounts: { total: 1, accepted: 1, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: ['task-a'], reasons: [], sequence: 1,
    };
    const { persistence, coordinator } = setup([first]);
    const result = await coordinator.finalize({
      snapshot: snapshot(), cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    });
    expect(result).toEqual(first);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('refuses non-terminal cycles and tasks with retries remaining', async () => {
    const { persistence, coordinator } = setup();
    await expect(coordinator.finalize({
      snapshot: snapshot('waiting'), cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/not terminal/);
    const base = snapshot();
    const retryable: ResearchFollowUpCycleLifecycleSnapshot = {
      ...base, tasks: base.tasks.map(task => ({ ...task, retryAssessment: {
        decision: 'retry_eligible' as const, attempts: 1, maxAttempts: 3, remainingAttempts: 2, reason: 'Retry.',
      } })),
    };
    await expect(coordinator.finalize({
      snapshot: retryable, cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/retries remaining/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('rejects a terminal label that disagrees with task outcomes', async () => {
    const { persistence, coordinator } = setup();
    const inconsistent: ResearchFollowUpCycleLifecycleSnapshot = {
      ...snapshot(),
      status: 'failed',
    };
    await expect(coordinator.finalize({
      snapshot: inconsistent, cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/does not match task outcomes/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('rejects duplicate task identities before persisting a finalization', async () => {
    const { persistence, coordinator } = setup();
    const base = snapshot();
    const duplicate: ResearchFollowUpCycleLifecycleSnapshot = {
      ...base,
      tasks: [...base.tasks, { ...base.tasks[0]! }],
    };
    await expect(coordinator.finalize({
      snapshot: duplicate, cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/unique, non-empty task identities/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('rejects accepted tasks without a completed journal operation', async () => {
    const { persistence, coordinator } = setup([], []);
    await expect(coordinator.finalize({
      snapshot: snapshot(), cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/durably acknowledged operation/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('rejects unfinished journal operations even when the supplied snapshot is terminal', async () => {
    const { persistence, coordinator } = setup([], [{
      idempotencyKey: 'op-task-a', sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a',
      requestHash: 'hash', status: 'result_ready', ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      createdAt: at, updatedAt: at,
    }]);
    await expect(coordinator.finalize({
      snapshot: snapshot(), cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/durably acknowledged operation/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('rejects lifecycle attempt counts that disagree with the durable journal', async () => {
    const { persistence, coordinator } = setup();
    const inconsistent = { ...snapshot(), tasks: snapshot().tasks.map(task => ({ ...task, attempts: 2 })) };
    await expect(coordinator.finalize({
      snapshot: inconsistent, cycleId: 'cycle-1', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/attempt count mismatch/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });

  it('requires a persisted cycle snapshot matching the lifecycle revision', async () => {
    const { persistence, coordinator } = setup();
    vi.mocked(persistence.listCycles).mockResolvedValue([]);
    await expect(coordinator.finalize({
      snapshot: snapshot(), cycleId: 'missing', cycleNumber: 2, finalizedAt: at,
    })).rejects.toThrow(/persisted cycle snapshot/);
    expect(persistence.appendFinalization).not.toHaveBeenCalled();
  });
});
