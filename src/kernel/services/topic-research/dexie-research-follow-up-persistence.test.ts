import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResearchFollowUpCycle } from './research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import type { ResearchFollowUpFinalization } from '../../contracts/topic-research-follow-up-persistence';
import { DexieResearchFollowUpPersistence } from './dexie-research-follow-up-persistence';

const mocks = vi.hoisted(() => {
  const rows = new Map<string, { id: string; value: unknown; createdAt?: number; version?: number }>();
  const get = vi.fn(async (id: string) => rows.get(id));
  const add = vi.fn(async (row: { id: string; value: unknown; createdAt?: number; version?: number }) => {
    if (rows.has(row.id)) throw new Error('ConstraintError');
    rows.set(row.id, row);
  });
  const put = vi.fn(async (row: { id: string; value: unknown; createdAt?: number; version?: number }) => rows.set(row.id, row));
  const toArray = vi.fn(async () => [...rows.values()]);
  const startsWith = vi.fn((prefix: string) => ({ toArray: async () => [...rows.values()].filter(row => row.id.startsWith(prefix)) }));
  const where = vi.fn(() => ({ startsWith }));
  const transaction = vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<unknown>) => callback());
  return { rows, get, add, put, toArray, startsWith, where, transaction };
});

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: { get: mocks.get, add: mocks.add, put: mocks.put, where: mocks.where },
    transaction: mocks.transaction,
  }),
}));

const at = '2026-12-21T12:00:00.000Z';
const sessionId = 'trs-follow-up';
const review = (id = 'review-1'): ResearchFollowUpReviewHistory => ({
  id, sessionId, sessionRevision: 3, queueId: 'queue-1', reviewedAt: at,
  entries: [{
    id: id + ':task-1', taskId: 'task-1', kind: 'fill_coverage_gap',
    disposition: 'needs_review', executionStatus: 'partial', acceptedCriteria: [],
    missingCriteria: ['source_evidence'], answerRevisionIds: [], sourceIds: [],
    resolutionHistoryEntryIds: [], detail: 'Evidence incomplete.', reviewedAt: at,
  }],
});
const finalization = (id = 'final-1'): ResearchFollowUpFinalization => ({
  id, sessionId, cycleNumber: 2, cycleId: 'cycle-1', planId: 'plan-1', queueId: 'feedback-queue', sessionRevision: 3, planSessionRevision: 3,
  status: 'completed', finalizedAt: at,
  taskCounts: { total: 1, accepted: 1, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
  taskIds: ['task-1'], reasons: [],
});
const cycle = (id = 'cycle-1', revision = 3): ResearchFollowUpCycle => ({
  id, sessionId, sessionRevision: revision, calculatedAt: at,
  freshQueue: { id: 'fresh-queue', sessionId, sessionRevision: revision, calculatedAt: at, tasks: [] },
  feedback: {
    queue: { id: 'feedback-queue', sessionId, sessionRevision: revision, calculatedAt: at, tasks: [] },
    acceptedTaskIds: [], retryTaskIds: [], deferredTaskIds: [], reviewByTaskId: {}, explanations: {},
  },
  plan: { id: 'plan-1', sessionId, sessionRevision: revision, queueId: 'feedback-queue', calculatedAt: at, waves: [], blockedTaskIds: [] },
} as unknown as ResearchFollowUpCycle);

describe('DexieResearchFollowUpPersistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows.clear();
    mocks.rows.set('topic-research:session:' + sessionId, {
      id: 'topic-research:session:' + sessionId,
      value: { id: sessionId, revision: 3, cycles: [{ cycleNumber: 2 }] },
    });
  });

  it('appends review batches, loads them in time order, and makes identical retries idempotent', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendReviewHistory(review('later'));
    await store.appendReviewHistory({ ...review('earlier'), reviewedAt: '2026-12-21T11:00:00.000Z' });
    await store.appendReviewHistory(review('later'));
    const histories = await store.listReviewHistories(sessionId);
    expect(histories.map(item => item.id)).toEqual(['earlier', 'later']);
    await expect(store.appendReviewHistory({ ...review('later'), queueId: 'different' }))
      .rejects.toThrow(/cannot be overwritten/);
  });

  it('preserves append order when review batches share the same timestamp', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendReviewHistory(review('z-appended-first'));
    await store.appendReviewHistory(review('a-appended-second'));
    const histories = await store.listReviewHistories(sessionId);
    expect(histories.map(item => item.id)).toEqual(['z-appended-first', 'a-appended-second']);
  });

  it('rejects malformed review entry enums, duplicate entry IDs, and inconsistent dispositions', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const valid = review();

    await expect(store.appendReviewHistory({
      ...valid,
      entries: [{ ...valid.entries[0], kind: 'unknown_task' }],
    } as unknown as ResearchFollowUpReviewHistory)).rejects.toThrow(/invalid, empty, or duplicate/);

    await expect(store.appendReviewHistory({
      ...valid,
      entries: [valid.entries[0], { ...valid.entries[0], taskId: 'task-2' }],
    })).rejects.toThrow(/invalid, empty, or duplicate/);

    await expect(store.appendReviewHistory({
      ...valid,
      entries: [{ ...valid.entries[0], executionStatus: 'failed', disposition: 'accepted' }],
    } as unknown as ResearchFollowUpReviewHistory)).rejects.toThrow(/does not match/);

    await expect(store.appendReviewHistory({
      ...valid,
      sessionRevision: Number.MAX_SAFE_INTEGER + 1,
    })).rejects.toThrow(/history is invalid/);
  });

  it('accepts aggregated review history with entries from earlier batches and repeated task IDs', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const first = review('review-5');
    const second = review('review-6');
    await store.appendReviewHistory({
      ...second,
      entries: [
        { ...first.entries[0], id: 'review-5:task-1' },
        { ...second.entries[0], id: 'review-6:task-1' },
      ],
    });
    expect(await store.listReviewHistories(sessionId)).toHaveLength(1);
  });

  it('rejects foreign, future, and stale-session review history', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await expect(store.appendReviewHistory({ ...review(), sessionId: 'other' })).rejects.toThrow(/session/);
    await expect(store.appendReviewHistory({ ...review(), sessionRevision: 4 })).rejects.toThrow(/future/);
    mocks.rows.set('topic-research:session:' + sessionId, {
      id: 'topic-research:session:' + sessionId, value: { id: sessionId, revision: 2 },
    });
    await expect(store.appendReviewHistory(review())).rejects.toThrow(/future/);
  });

  it('persists immutable cycle snapshots with sequence compare-and-swap', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const first = await store.appendCycle(cycle(), 0);
    expect(first.sequence).toBe(1);
    await expect(store.appendCycle(cycle('cycle-2'), 0)).rejects.toThrow(/sequence changed/);
    const second = await store.appendCycle(cycle('cycle-2'), 1);
    expect(second.sequence).toBe(2);
    expect((await store.listCycles(sessionId)).map(item => item.sequence)).toEqual([1, 2]);
    await store.appendCycle(cycle(), 0); // identical retry is idempotent
    await expect(store.appendCycle({ ...cycle(), calculatedAt: '2026-12-21T13:00:00.000Z' }, 2))
      .rejects.toThrow(/cannot be overwritten/);
  });

  it('rejects cycle history with sequence gaps or a missing or inconsistent head', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const prefix = 'topic-research:follow-up:cycle:' + encodeURIComponent(sessionId) + ':';
    const headId = 'topic-research:follow-up:head:' + encodeURIComponent(sessionId);
    const record = (id: string, sequence: number) => ({
      id, sessionId, sessionRevision: 3, sequence, calculatedAt: at, cycle: cycle(id),
    });

    mocks.rows.set(prefix + 'first', { id: prefix + 'first', value: record('first', 1) });
    await expect(store.listCycles(sessionId)).rejects.toThrow(/head does not match/);

    mocks.rows.set(headId, { id: headId, value: { sessionId, sequence: 2, updatedAt: at } });
    await expect(store.listCycles(sessionId)).rejects.toThrow(/head does not match/);

    mocks.rows.set(prefix + 'second', { id: prefix + 'second', value: record('second', 3) });
    mocks.rows.set(headId, { id: headId, value: { sessionId, sequence: 2, updatedAt: at } });
    await expect(store.listCycles(sessionId)).rejects.toThrow(/sequence contains a gap or duplicate/);
    await expect(store.appendCycle(cycle('third'), 2)).rejects.toThrow(/sequence contains a gap or duplicate/);
  });

  it('requires the previous session cycle to be finalized before persisting the next cycle', async () => {
    const store = new DexieResearchFollowUpPersistence();
    mocks.rows.set('topic-research:session:' + sessionId, {
      id: 'topic-research:session:' + sessionId,
      value: { id: sessionId, revision: 3, cycles: [{ cycleNumber: 1 }, { cycleNumber: 2 }] },
    });
    await expect(store.appendCycle(cycle('cycle-2'), 0))
      .rejects.toThrow(/Previous Topic Research cycle must be durably finalized/);
  });

  it('persists finalizations only against a stored cycle with sequence CAS and idempotent retries', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const first = await store.appendFinalization(finalization(), 0, []);
    expect(first.sequence).toBe(1);
    await store.appendFinalization(finalization(), 0, []);
    expect((await store.listFinalizations(sessionId)).map(item => item.sequence)).toEqual([1]);
    await expect(store.appendFinalization(finalization('final-2'), 0, [])).rejects.toThrow(/sequence changed/);
    await expect(store.appendCycle(cycle('duplicate-cycle-2'), 1)).rejects.toThrow(/already finalized/);
    mocks.rows.set('topic-research:session:' + sessionId, {
      id: 'topic-research:session:' + sessionId, value: { id: sessionId, revision: 3, cycles: [{ cycleNumber: 2 }, { cycleNumber: 3 }] },
    });
    await store.appendCycle(cycle('cycle-2'), 1);
    const second = await store.appendFinalization({ ...finalization('final-2'), cycleNumber: 3, cycleId: 'cycle-2' }, 1, []);
    expect(second.sequence).toBe(2);
    await expect(store.appendFinalization({
      ...finalization('final-2'), cycleNumber: 3, cycleId: 'cycle-2', status: 'needs_review',
      taskCounts: { ...finalization('final-2').taskCounts, accepted: 0, needsReview: 1 },
    }, 2, []))
      .rejects.toThrow(/cannot be overwritten/);
  });

  it('rejects finalization history with sequence gaps, duplicates, or cycle regressions', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const record = (id: string, sequence: number, cycleNumber: number) => ({
      ...finalization(id), sequence, cycleNumber,
    });
    mocks.rows.set('topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':gap', {
      id: 'topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':gap',
      value: record('gap', 2, 2),
    });
    mocks.rows.set('topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId), {
      id: 'topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId),
      value: { sessionId, sequence: 2, updatedAt: at },
    });
    await expect(store.listFinalizations(sessionId)).rejects.toThrow(/sequence contains a gap or duplicate/);

    mocks.rows.delete('topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':gap');
    mocks.rows.set('topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':first', {
      id: 'topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':first',
      value: record('first', 1, 3),
    });
    mocks.rows.set('topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':second', {
      id: 'topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':second',
      value: record('second', 2, 2),
    });
    mocks.rows.set('topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId), {
      id: 'topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId),
      value: { sessionId, sequence: 2, updatedAt: at },
    });
    await expect(store.listFinalizations(sessionId)).rejects.toThrow(/cycle chronology is corrupted/);
  });

  it('rejects finalization history when its persisted head is missing or inconsistent', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const id = 'head-check';
    const key = 'topic-research:follow-up:finalization:' + encodeURIComponent(sessionId) + ':' + id;
    mocks.rows.set(key, {
      id: key,
      value: { ...finalization(id), sequence: 1 },
    });
    await expect(store.listFinalizations(sessionId)).rejects.toThrow(/head does not match/);
    mocks.rows.set('topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId), {
      id: 'topic-research:follow-up:finalization-head:' + encodeURIComponent(sessionId),
      value: { sessionId, sequence: 2, updatedAt: at },
    });
    await expect(store.listFinalizations(sessionId)).rejects.toThrow(/head does not match/);
  });

  it('refuses finalization when the persisted cycle history head is corrupt', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const headId = 'topic-research:follow-up:head:' + encodeURIComponent(sessionId);
    mocks.rows.set(headId, {
      id: headId,
      value: { sessionId, sequence: 2, updatedAt: at },
    });
    await expect(store.appendFinalization(finalization(), 0, []))
      .rejects.toThrow(/cycle head does not match/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);
  });

  it('rejects finalizations with missing cycles, inconsistent counts, or stale session revisions', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await expect(store.appendFinalization(finalization(), 0, [])).rejects.toThrow(/cycle snapshot/);
    await store.appendCycle(cycle(), 0);
    await expect(store.appendFinalization({
      ...finalization(), taskCounts: { ...finalization().taskCounts, total: 2 },
    }, 0, [])).rejects.toThrow(/counts/);
    mocks.rows.set('topic-research:session:' + sessionId, {
      id: 'topic-research:session:' + sessionId, value: { id: sessionId, revision: 4 },
    });
    await expect(store.appendFinalization(finalization(), 0, [])).rejects.toThrow(/Stale follow-up finalization/);
  });

  it('rejects a stale journal snapshot inside the finalization transaction', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const operation = {
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      requestHash: 'hash', status: 'result_ready', ownerId: 'worker', fencingEpoch: 2,
      attempts: 2, createdAt: at, updatedAt: at,
    };
    mocks.rows.set('topic-research:operation:op-task-1', {
      id: 'topic-research:operation:op-task-1', value: operation,
    });
    await expect(store.appendFinalization(finalization(), 0, [{
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      status: 'completed', ownerId: 'worker', fencingEpoch: 1, attempts: 1, updatedAt: at,
    }])).rejects.toThrow(/journal changed/);
    expect((await store.listFinalizations(sessionId))).toHaveLength(0);
  });

  it('refuses direct finalization while a journal operation is still running or result-ready', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const operation = {
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      requestHash: 'hash', status: 'running', ownerId: 'worker', fencingEpoch: 1,
      attempts: 1, createdAt: at, updatedAt: at,
    };
    mocks.rows.set('topic-research:operation:op-task-1', {
      id: 'topic-research:operation:op-task-1', value: operation,
    });
    const guard = [{
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      status: 'running' as const, ownerId: 'worker', fencingEpoch: 1, attempts: 1, updatedAt: at,
    }];
    await expect(store.appendFinalization(finalization(), 0, guard))
      .rejects.toThrow(/contains unfinished work/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);

    mocks.rows.set('topic-research:operation:op-task-1', {
      id: 'topic-research:operation:op-task-1',
      value: { ...operation, status: 'result_ready' },
    });
    await expect(store.appendFinalization(finalization(), 0, [{
      ...guard[0], status: 'result_ready',
    }])).rejects.toThrow(/contains unfinished work/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);
  });

  it('refuses direct finalization while a failed journal operation remains retryable', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const operation = {
      idempotencyKey: 'op-task-retryable', sessionId, cycleNumber: 2, questionId: 'task-1',
      requestHash: 'hash', status: 'failed', ownerId: 'worker', fencingEpoch: 1,
      attempts: 1, createdAt: at, updatedAt: at, error: 'Temporary failure', retryable: true,
    };
    mocks.rows.set('topic-research:operation:op-task-retryable', {
      id: 'topic-research:operation:op-task-retryable', value: operation,
    });
    await expect(store.appendFinalization(finalization(), 0, [{
      idempotencyKey: 'op-task-retryable', sessionId, cycleNumber: 2, questionId: 'task-1',
      status: 'failed', ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      updatedAt: at, retryable: true,
    }])).rejects.toThrow(/contains retryable failures/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);
  });

  it('fails closed on malformed journal identity before filtering by cycle', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    mocks.rows.set('topic-research:operation:malformed-cycle', {
      id: 'topic-research:operation:malformed-cycle',
      value: {
        idempotencyKey: 'malformed-cycle', sessionId, cycleNumber: '2',
        questionId: 'task-1', requestHash: 'hash', status: 'completed',
        ownerId: 'worker', fencingEpoch: 1, attempts: 1,
        createdAt: at, updatedAt: at,
      },
    });
    await expect(store.appendFinalization(finalization(), 0, []))
      .rejects.toThrow(/corrupted operation journal record/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);
  });

  it('rejects a malformed retryable flag in the persisted operation journal', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    mocks.rows.set('topic-research:operation:op-task-malformed', {
      id: 'topic-research:operation:op-task-malformed',
      value: {
        idempotencyKey: 'op-task-malformed', sessionId, cycleNumber: 2, questionId: 'task-1',
        requestHash: 'hash', status: 'failed', ownerId: 'worker', fencingEpoch: 1,
        attempts: 1, createdAt: at, updatedAt: at, retryable: 'yes',
      },
    });
    await expect(store.appendFinalization(finalization(), 0, []))
      .rejects.toThrow(/corrupted operation journal record/);
    expect(await store.listFinalizations(sessionId)).toHaveLength(0);
  });

  it('accepts a matching journal snapshot and appends finalization atomically', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    const operation = {
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      requestHash: 'hash', status: 'completed', ownerId: 'worker', fencingEpoch: 1,
      attempts: 1, createdAt: at, updatedAt: at, resultRef: 'answer:task-1',
    };
    mocks.rows.set('topic-research:operation:op-task-1', {
      id: 'topic-research:operation:op-task-1', value: operation,
    });
    const result = await store.appendFinalization(finalization(), 0, [{
      idempotencyKey: 'op-task-1', sessionId, cycleNumber: 2, questionId: 'task-1',
      status: 'completed', ownerId: 'worker', fencingEpoch: 1, attempts: 1, updatedAt: at,
    }]);
    expect(result.sequence).toBe(1);
  });

  it('rejects finalization timestamps earlier than their persisted cycle snapshot', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    await expect(store.appendFinalization({
      ...finalization(), finalizedAt: '2026-12-21T11:59:59.999Z',
    }, 0, [])).rejects.toThrow(/timestamp cannot precede/);
  });

  it('rejects a finalization status that conflicts with its persisted task counts', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await store.appendCycle(cycle(), 0);
    await expect(store.appendFinalization({
      ...finalization(),
      status: 'blocked',
      taskCounts: {
        total: 1, accepted: 0, skipped: 0, needsReview: 1, rejected: 0, blocked: 0, failed: 0,
      },
    }, 0, [])).rejects.toThrow(/status does not match persisted task counts/);
  });

  it('rejects unsafe integer revisions, sequences, and task counters', async () => {
    const store = new DexieResearchFollowUpPersistence();
    const unsafe = Number.MAX_SAFE_INTEGER + 1;

    await expect(store.appendReviewHistory({
      ...review(), sessionRevision: unsafe,
    })).rejects.toThrow(/review history is invalid/);

    await expect(store.appendCycle(cycle('unsafe-revision', unsafe), 0))
      .rejects.toThrow(/identity or revision is invalid/);

    await expect(store.appendCycle(cycle('unsafe-sequence'), unsafe))
      .rejects.toThrow(/sequence must be a non-negative integer/);

    await expect(store.appendFinalization({
      ...finalization(),
      taskCounts: { ...finalization().taskCounts, total: unsafe },
    }, 0, [])).rejects.toThrow(/task counts are inconsistent/);

    await expect(store.appendFinalization(finalization(), unsafe, []))
      .rejects.toThrow(/sequence must be a non-negative integer/);
  });

  it('rejects malformed cycle and finalization nested structures without runtime type errors', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await expect(store.appendCycle(null as never, 0))
      .rejects.toThrow(/identity or revision is invalid/);

    await expect(store.appendFinalization({
      ...finalization(), taskIds: [42],
    } as never, 0, [])).rejects.toThrow(/identity or status is invalid/);

    await expect(store.appendFinalization({
      ...finalization(), reasons: [null],
    } as never, 0, [])).rejects.toThrow(/identity or status is invalid/);

    await expect(store.appendFinalization({
      ...finalization(), taskCounts: null,
    } as never, 0, [])).rejects.toThrow(/identity or status is invalid/);
  });

  it('rejects cycles calculated against an outdated session revision', async () => {
    const store = new DexieResearchFollowUpPersistence();
    await expect(store.appendCycle(cycle('stale', 2), 0)).rejects.toThrow(/Stale follow-up cycle/);
  });
});
