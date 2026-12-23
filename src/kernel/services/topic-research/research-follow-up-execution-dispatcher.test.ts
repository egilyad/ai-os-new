import { describe, expect, it, vi } from 'vitest';
import type {
  TopicResearchOperationAcquireResult,
  TopicResearchOperationJournal,
  TopicResearchOperationRecord,
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPlan } from './research-follow-up-planner';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';
import type { ResearchFollowUpExecutionOutcome } from './research-follow-up-review';
import { ResearchFollowUpExecutionDispatcher } from './research-follow-up-execution-dispatcher';

const at = '2026-12-21T12:00:00.000Z';
const task = (id: string): ResearchFollowUpTask => ({
  id, kind: 'fill_coverage_gap', profileNodeId: 'p1', questionIds: ['q1'],
  contradictionIds: [], sourceIds: [], dimensions: ['evidence'], priority: 0.8,
  explanation: 'Fill evidence gap.', signals: ['coverage_gap'],
});
const queue: ResearchFollowUpQueue = {
  id: 'queue-1', sessionId: 'session-1', sessionRevision: 4, calculatedAt: at,
  tasks: [task('task-a'), task('task-b')],
};
const plan: ResearchFollowUpPlan = {
  id: 'plan-1', sessionId: 'session-1', sessionRevision: 4, queueId: queue.id,
  calculatedAt: at,
  waves: [
    { waveIndex: 0, taskIds: ['task-a'], requiresCheckpoint: true, priorityRange: { highest: 0.8, lowest: 0.8 } },
    { waveIndex: 1, taskIds: ['task-b'], requiresCheckpoint: false, priorityRange: { highest: 0.8, lowest: 0.8 } },
  ],
  blocked: [], deferredTaskIds: [],
  dependencies: [
    { taskId: 'task-a', dependsOnTaskIds: [] },
    { taskId: 'task-b', dependsOnTaskIds: ['task-a'] },
  ],
};
const session = {
  id: 'session-1', title: 'Follow-up dispatch', status: 'paused', revision: 4,
  profile: { version: 1, nodes: [], createdAt: at, updatedAt: at },
  grid: { id: 'grid-1', topicTitle: 'Topic', nodes: [], dimensions: [], createdAt: at, updatedAt: at },
  answerRevisions: [], sources: [], coverageSnapshots: [],
  cycles: [{ cycleNumber: 2, status: 'paused', gridVersion: 1, startedAt: at, updatedAt: at }],
  createdAt: at, updatedAt: at,
} as unknown as TopicResearchSessionRecord;

class MemoryJournal implements TopicResearchOperationJournal {
  records = new Map<string, TopicResearchOperationRecord>();
  nextKind: 'acquired' | 'busy' | 'failed' = 'acquired';
  async acquire<TResult>(input: {
    idempotencyKey: string; sessionId: string; cycleNumber: number; questionId: string;
    requestHash: string; ownerId: string; at: string; staleBefore: string;
  }): Promise<TopicResearchOperationAcquireResult<TResult>> {
    const old = this.records.get(input.idempotencyKey);
    if (old?.status === 'completed') return { kind: 'completed', record: old as TopicResearchOperationRecord<TResult> };
    if (old?.status === 'result_ready') {
      const reclaimed = { ...old, ownerId: input.ownerId, fencingEpoch: old.fencingEpoch + 1 };
      this.records.set(input.idempotencyKey, reclaimed);
      return { kind: 'result_ready', record: reclaimed as TopicResearchOperationRecord<TResult> };
    }
    if (this.nextKind === 'busy') {
      const record: TopicResearchOperationRecord<TResult> = {
        idempotencyKey: input.idempotencyKey, sessionId: input.sessionId, cycleNumber: input.cycleNumber,
        questionId: input.questionId, requestHash: input.requestHash, status: 'running',
        ownerId: 'other', fencingEpoch: 3, attempts: 1, createdAt: input.at, updatedAt: input.at,
      };
      this.records.set(input.idempotencyKey, record);
      return { kind: 'busy', record };
    }
    if (this.nextKind === 'failed') {
      const record: TopicResearchOperationRecord<TResult> = {
        idempotencyKey: input.idempotencyKey, sessionId: input.sessionId, cycleNumber: input.cycleNumber,
        questionId: input.questionId, requestHash: input.requestHash, status: 'failed',
        ownerId: input.ownerId, fencingEpoch: 1, attempts: 1, createdAt: input.at, updatedAt: input.at,
        error: 'permanent', retryable: false,
      };
      this.records.set(input.idempotencyKey, record);
      return { kind: 'failed', record };
    }
    const record: TopicResearchOperationRecord<TResult> = {
      idempotencyKey: input.idempotencyKey, sessionId: input.sessionId, cycleNumber: input.cycleNumber,
      questionId: input.questionId, requestHash: input.requestHash, status: 'running',
      ownerId: input.ownerId, fencingEpoch: 1, attempts: 1, createdAt: input.at, updatedAt: input.at,
    };
    this.records.set(input.idempotencyKey, record);
    return { kind: 'acquired', record };
  }
  async saveResult(key: string, owner: string, epoch: number, result: unknown, timestamp: string) {
    const record = this.records.get(key);
    if (!record || record.ownerId !== owner || record.fencingEpoch !== epoch || record.status !== 'running') return false;
    this.records.set(key, { ...record, status: 'result_ready', result, updatedAt: timestamp });
    return true;
  }
  async complete(key: string, owner: string, epoch: number, resultRef: string, timestamp: string) {
    const record = this.records.get(key);
    if (!record || record.ownerId !== owner || record.fencingEpoch !== epoch || record.status !== 'result_ready') return false;
    this.records.set(key, { ...record, status: 'completed', resultRef, updatedAt: timestamp });
    return true;
  }
  async fail(key: string, owner: string, epoch: number, error: string, retryable: boolean, timestamp: string) {
    const record = this.records.get(key);
    if (!record || record.ownerId !== owner || record.fencingEpoch !== epoch || record.status !== 'running') return false;
    this.records.set(key, { ...record, status: 'failed', error, retryable, updatedAt: timestamp });
    return true;
  }
  async listBySession(id: string) {
    return [...this.records.values()].filter(record => record.sessionId === id);
  }
}

function setup(current: TopicResearchSessionRecord = session) {
  const sessions: TopicResearchSessionStore = {
    create: vi.fn(async () => undefined), get: vi.fn(async () => current), list: vi.fn(async () => [current]),
    saveCheckpoint: vi.fn(async () => undefined), claimForRun: vi.fn(async () => null),
    recoverRunningSession: vi.fn(async () => null), saveOwned: vi.fn(async () => false),
  };
  const journal = new MemoryJournal();
  return { dispatcher: new ResearchFollowUpExecutionDispatcher(sessions, journal), sessions, journal };
}
const outcome = (taskId: string): ResearchFollowUpExecutionOutcome => ({
  taskId, status: 'completed', answerRevisionIds: ['answer-1'], sourceIds: ['source-1'],
});

describe('ResearchFollowUpExecutionDispatcher', () => {
  it('persists a result_ready hand-off and requires explicit acknowledgement', async () => {
    const { dispatcher, journal } = setup();
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const result = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    });
    expect(result.items[0]?.status).toBe('result_ready');
    expect(execute).toHaveBeenCalledTimes(1);
    const item = result.items[0]!;
    expect(await dispatcher.acknowledge({
      operationKey: item.operationKey, ownerId: item.ownerId!, fencingEpoch: item.fencingEpoch!,
      resultRef: 'checkpoint:answer-1', at,
    })).toBe(true);
    expect([...journal.records.values()][0]?.status).toBe('completed');
  });

  it('replays a durable result without executing it again and preserves completed state', async () => {
    const { dispatcher } = setup();
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const first = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    });
    const item = first.items[0]!;
    const replay = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-2', at: '2026-12-21T12:01:00.000Z',
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    });
    expect(replay.items[0]?.status).toBe('result_ready');
    expect(execute).toHaveBeenCalledTimes(1);
    await dispatcher.acknowledge({
      operationKey: item.operationKey, ownerId: 'worker-2', fencingEpoch: item.fencingEpoch! + 1,
      resultRef: 'checkpoint:answer-1', at,
    });
    const completed = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-3', at: '2026-12-21T12:02:00.000Z',
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    });
    expect(completed.items[0]?.status).toBe('completed');
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('blocks dependent waves until the prerequisite operation is acknowledged', async () => {
    const { dispatcher } = setup();
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const blocked = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 1, execute,
    });
    expect(blocked.items[0]?.status).toBe('blocked');
    expect(execute).not.toHaveBeenCalled();
  });


  it('accepts a prerequisite acknowledged under an earlier plan after checkpoint-driven replanning', async () => {
    const { dispatcher, journal } = setup({ ...session, revision: 5 });
    journal.records.set('trs:follow-up:v1:session-1:c2:pplan-1:ttask-a', {
      idempotencyKey: 'trs:follow-up:v1:session-1:c2:pplan-1:ttask-a',
      sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a', requestHash: 'old-plan',
      status: 'completed', ownerId: 'worker-1', fencingEpoch: 1, attempts: 1,
      createdAt: at, updatedAt: at, result: outcome('task-a'), resultRef: 'checkpoint:answer-a',
    });
    const nextQueue = { ...queue, id: 'queue-2', sessionRevision: 5 };
    const nextPlan = { ...plan, id: 'plan-2', queueId: 'queue-2', sessionRevision: 5 };
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const result = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-2', at: '2026-12-21T12:05:00.000Z',
      staleBefore: '2026-12-21T11:00:00.000Z', queue: nextQueue,
      plan: nextPlan, waveIndex: 1, execute,
    });
    expect(result.items[0]?.status).toBe('result_ready');
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'task-b' }), expect.any(String));
  });

  it('uses absolute timestamps when deciding whether the latest failure is retryable', async () => {
    const { dispatcher, journal } = setup();
    journal.records.set('older-attempt', {
      idempotencyKey: 'older-attempt', sessionId: 'session-1', cycleNumber: 2,
      questionId: 'task-a', requestHash: 'older', status: 'failed',
      ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      createdAt: '2026-12-21T09:00:00.000Z',
      updatedAt: '2026-12-21T13:00:00.000+02:00',
      error: 'Older retryable failure', retryable: true,
    });
    journal.records.set('newer-attempt', {
      idempotencyKey: 'newer-attempt', sessionId: 'session-1', cycleNumber: 2,
      questionId: 'task-a', requestHash: 'newer', status: 'failed',
      ownerId: 'worker', fencingEpoch: 2, attempts: 1,
      createdAt: '2026-12-21T10:30:00.000Z',
      updatedAt: '2026-12-21T11:30:00.000Z',
      error: 'Latest non-retryable failure', retryable: false,
    });
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const result = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-2', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0,
      execute,
    });
    expect(result.items[0]?.status).toBe('blocked');
    expect(result.items[0]?.detail).toMatch(/latest journal failure is not explicitly retryable/i);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks dispatch when the current-cycle attempt limit has been reached', async () => {
    const { dispatcher, journal } = setup();
    journal.records.set('trs:follow-up:v1:session-1:c2:pold-plan:ttask-a', {
      idempotencyKey: 'trs:follow-up:v1:session-1:c2:pold-plan:ttask-a',
      sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a', requestHash: 'old',
      status: 'failed', ownerId: 'worker', fencingEpoch: 1, attempts: 3,
      createdAt: at, updatedAt: at, error: 'temporary', retryable: true,
    });
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    const result = await dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-2', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0,
      maxAttempts: 3, execute,
    });
    expect(result.items[0]?.status).toBe('blocked');
    expect(result.items[0]?.detail).toMatch(/Retry limit reached/);
    expect(execute).not.toHaveBeenCalled();
  });

  it('preserves busy and non-retryable failed journal states', async () => {
    const busy = setup();
    busy.journal.nextKind = 'busy';
    const busyResult = await busy.dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0,
      execute: async item => outcome(item.id),
    });
    expect(busyResult.items[0]?.status).toBe('busy');

    const failed = setup();
    failed.journal.nextKind = 'failed';
    const failedResult = await failed.dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0,
      execute: async item => outcome(item.id),
    });
    expect(failedResult.items[0]?.status).toBe('failed');
  });

  it('rejects stale plans and does not run on a running session', async () => {
    const stale = setup({ ...session, revision: 5 });
    const execute = vi.fn(async (item: ResearchFollowUpTask) => outcome(item.id));
    await expect(stale.dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    })).rejects.toThrow(/stale/);
    expect(execute).not.toHaveBeenCalled();

    const running = setup({ ...session, status: 'running' });
    await expect(running.dispatcher.dispatchWave({
      sessionId: 'session-1', ownerId: 'worker-1', at,
      staleBefore: '2026-12-21T11:00:00.000Z', queue, plan, waveIndex: 0, execute,
    })).rejects.toThrow(/non-running/);
  });
});
