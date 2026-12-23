import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DexieTopicResearchOperationJournal } from './dexie-topic-research-operation-journal';

const mocks = vi.hoisted(() => {
  const rows = new Map<string, { id: string; value: unknown; version?: number }>();
  const get = vi.fn(async (id: string) => rows.get(id));
  const add = vi.fn(async (row: { id: string; value: unknown; version?: number }) => {
    if (rows.has(row.id)) throw new Error('ConstraintError');
    rows.set(row.id, row);
  });
  const put = vi.fn(async (row: { id: string; value: unknown; version?: number }) => { rows.set(row.id, row); });
  const toArray = vi.fn(async (prefix: string) => [...rows.values()].filter(row => row.id.startsWith(prefix)));
  const startsWith = vi.fn((prefix: string) => ({ toArray: () => toArray(prefix) }));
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

const base = {
  idempotencyKey: 'trs:v1:s1:c1:g1:q1',
  sessionId: 's1', cycleNumber: 1, questionId: 'q1',
  requestHash: 'hash-q1', ownerId: 'worker-a',
  at: '2026-12-21T10:00:00.000Z', staleBefore: '2026-12-21T09:59:00.000Z',
};

describe('DexieTopicResearchOperationJournal', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.rows.clear(); });

  it('acquires once and returns busy to a concurrent owner', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const first = await journal.acquire(base);
    expect(first.kind).toBe('acquired');
    if (first.kind !== 'acquired') return;
    expect(first.record.fencingEpoch).toBe(1);
    const concurrent = await journal.acquire({ ...base, ownerId: 'worker-b' });
    expect(concurrent.kind).toBe('busy');
  });

  it('reclaims stale work with a higher fencing epoch and preserves a ready result', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const first = await journal.acquire(base);
    if (first.kind !== 'acquired') throw new Error('expected acquisition');
    const payload = { answer: 'durable result', sourceIds: ['src-1'] };
    expect(await journal.saveResult(base.idempotencyKey, 'worker-a', 1, payload, base.at)).toBe(true);

    const resumed = await journal.acquire({
      ...base, ownerId: 'worker-b', at: '2026-12-21T10:10:00.000Z',
      staleBefore: '2026-12-21T10:05:00.000Z',
    });
    expect(resumed.kind).toBe('result_ready');
    if (resumed.kind !== 'result_ready') return;
    expect(resumed.record.fencingEpoch).toBe(2);
    expect(resumed.record.result).toEqual(payload);
    expect(await journal.saveResult(base.idempotencyKey, 'worker-a', 1, { answer: 'stale' }, base.at)).toBe(false);
    expect(await journal.complete(base.idempotencyKey, 'worker-b', 2, 'answer-r1', resumed.record.updatedAt)).toBe(true);

    const completed = await journal.acquire({ ...base, ownerId: 'worker-c' });
    expect(completed.kind).toBe('completed');
  });

  it('refuses new and retryable operation attempts after the cycle is finalized', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const finalizationId = 'finalized-cycle-1';
    const finalizationPrefix = 'topic-research:follow-up:finalization:' +
      encodeURIComponent(base.sessionId) + ':';
    const finalizationKey = finalizationPrefix + encodeURIComponent(finalizationId);
    const finalizationHeadKey = 'topic-research:follow-up:finalization-head:' +
      encodeURIComponent(base.sessionId);
    const finalizationRow = {
      id: finalizationKey,
      value: {
        id: finalizationId, sessionId: base.sessionId, cycleNumber: base.cycleNumber,
        sequence: 1, finalizedAt: base.at,
      },
    };
    mocks.rows.set(finalizationKey, finalizationRow);
    mocks.rows.set(finalizationHeadKey, {
      id: finalizationHeadKey,
      value: { sessionId: base.sessionId, sequence: 1, updatedAt: base.at },
    });

    await expect(journal.acquire(base)).rejects.toThrow(/cycle is finalized/);

    mocks.rows.delete(finalizationKey);
    mocks.rows.delete(finalizationHeadKey);
    const acquired = await journal.acquire(base);
    if (acquired.kind !== 'acquired') throw new Error('expected initial acquisition');
    expect(await journal.fail(base.idempotencyKey, 'worker-a', acquired.record.fencingEpoch,
      'temporary failure', true, base.at)).toBe(true);

    mocks.rows.set(finalizationKey, finalizationRow);
    mocks.rows.set(finalizationHeadKey, {
      id: finalizationHeadKey,
      value: { sessionId: base.sessionId, sequence: 1, updatedAt: base.at },
    });
    await expect(journal.acquire({
      ...base, ownerId: 'worker-b', at: '2026-12-21T10:02:00.000Z',
      staleBefore: '2026-12-21T10:01:00.000Z',
    })).rejects.toThrow(/cycle is finalized/);
  });

  it('rejects late result, completion, and failure mutations after cycle finalization', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const operations = await Promise.all([
      journal.acquire({ ...base, idempotencyKey: base.idempotencyKey + ':save', questionId: 'q-save' }),
      journal.acquire({ ...base, idempotencyKey: base.idempotencyKey + ':complete', questionId: 'q-complete' }),
      journal.acquire({ ...base, idempotencyKey: base.idempotencyKey + ':fail', questionId: 'q-fail' }),
    ]);
    for (const operation of operations) {
      if (operation.kind !== 'acquired') throw new Error('expected initial acquisition');
    }
    const save = operations[0]!;
    const complete = operations[1]!;
    const fail = operations[2]!;
    if (save.kind !== 'acquired' || complete.kind !== 'acquired' || fail.kind !== 'acquired') return;
    expect(await journal.saveResult(
      complete.record.idempotencyKey, complete.record.ownerId, complete.record.fencingEpoch,
      { answer: 'ready' }, base.at,
    )).toBe(true);

    const finalizationId = 'finalized-cycle-1';
    const prefix = 'topic-research:follow-up:finalization:' + encodeURIComponent(base.sessionId) + ':';
    const finalizationKey = prefix + encodeURIComponent(finalizationId);
    const headKey = 'topic-research:follow-up:finalization-head:' + encodeURIComponent(base.sessionId);
    mocks.rows.set(finalizationKey, {
      id: finalizationKey,
      value: {
        id: finalizationId, sessionId: base.sessionId, cycleNumber: base.cycleNumber,
        sequence: 1, finalizedAt: base.at,
      },
    });
    mocks.rows.set(headKey, {
      id: headKey, value: { sessionId: base.sessionId, sequence: 1, updatedAt: base.at },
    });

    await expect(journal.saveResult(
      save.record.idempotencyKey, save.record.ownerId, save.record.fencingEpoch,
      { answer: 'late' }, base.at,
    )).rejects.toThrow(/cycle is finalized/);
    await expect(journal.complete(
      complete.record.idempotencyKey, complete.record.ownerId, complete.record.fencingEpoch,
      'answer-r1', base.at,
    )).rejects.toThrow(/cycle is finalized/);
    await expect(journal.fail(
      fail.record.idempotencyKey, fail.record.ownerId, fail.record.fencingEpoch,
      'late failure', true, base.at,
    )).rejects.toThrow(/cycle is finalized/);
  });

  it('fails closed when finalization history or its head is incomplete or corrupted', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const finalizationId = 'finalized-cycle-1';
    const prefix = 'topic-research:follow-up:finalization:' +
      encodeURIComponent(base.sessionId) + ':';
    const finalizationKey = prefix + encodeURIComponent(finalizationId);
    const headKey = 'topic-research:follow-up:finalization-head:' + encodeURIComponent(base.sessionId);
    const record = {
      id: finalizationId, sessionId: base.sessionId, cycleNumber: base.cycleNumber,
      sequence: 1, finalizedAt: base.at,
    };
    mocks.rows.set(finalizationKey, { id: finalizationKey, value: record });

    await expect(journal.acquire(base)).rejects.toThrow(/head does not match/);

    mocks.rows.set(headKey, {
      id: headKey, value: { sessionId: base.sessionId, sequence: 2, updatedAt: base.at },
    });
    await expect(journal.acquire(base)).rejects.toThrow(/head does not match/);

    mocks.rows.set(headKey, {
      id: headKey, value: { sessionId: base.sessionId, sequence: 1, updatedAt: base.at },
    });
    mocks.rows.set(finalizationKey, {
      id: finalizationKey, value: { ...record, sequence: 2 },
    });
    await expect(journal.acquire(base)).rejects.toThrow(/history is corrupted or incomplete/);
  });

  it('compares stale leases by instant rather than timestamp string ordering', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const acquired = await journal.acquire({
      ...base, at: '2026-12-21T09:00:00+02:00',
      staleBefore: '2026-12-21T06:00:00Z',
    });
    expect(acquired.kind).toBe('acquired');

    const reclaimed = await journal.acquire({
      ...base, ownerId: 'worker-b', at: '2026-12-21T08:05:00Z',
      staleBefore: '2026-12-21T08:00:00Z',
    });
    expect(reclaimed.kind).toBe('acquired');
    if (reclaimed.kind === 'acquired') {
      expect(reclaimed.record.fencingEpoch).toBe(2);
    }
  });

  it('rejects invalid acquisition identity, cycle numbers, and timestamps before writing', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    await expect(journal.acquire({ ...base, cycleNumber: -1 }))
      .rejects.toThrow(/acquisition input is invalid/);
    await expect(journal.acquire({ ...base, at: 'not-a-date' }))
      .rejects.toThrow(/acquisition input is invalid/);
    await expect(journal.acquire({ ...base, ownerId: '  ' }))
      .rejects.toThrow(/acquisition input is invalid/);
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it('validates mutation timestamps and result/failure details before writing', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const acquired = await journal.acquire(base);
    if (acquired.kind !== 'acquired') throw new Error('expected acquisition');

    await expect(journal.saveResult(base.idempotencyKey, 'worker-a', 1, { answer: 'x' }, 'bad-date'))
      .rejects.toThrow(/mutation input is invalid/);
    await expect(journal.complete(base.idempotencyKey, 'worker-a', 1, '  ', base.at))
      .rejects.toThrow(/result reference must be non-empty/);
    await expect(journal.fail(base.idempotencyKey, 'worker-a', 1, '  ', true, base.at))
      .rejects.toThrow(/failure details are invalid/);
    await expect(journal.fail(base.idempotencyKey, 'worker-a', 1, 'error', 'yes' as unknown as boolean, base.at))
      .rejects.toThrow(/failure details are invalid/);

    const persisted = await journal.listBySession(base.sessionId);
    expect(persisted[0]?.status).toBe('running');
    expect(persisted[0]?.updatedAt).toBe(base.at);
  });

  it('refuses to reclaim an operation when fencing or attempt counters are exhausted', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const id = 'topic-research:operation:' + encodeURIComponent(base.idempotencyKey);
    mocks.rows.set(id, {
      id,
      value: {
        ...base, status: 'running', fencingEpoch: Number.MAX_SAFE_INTEGER,
        attempts: 1, createdAt: base.at, updatedAt: '2026-12-21T09:00:00.000Z',
      },
    });
    await expect(journal.acquire({
      ...base, ownerId: 'worker-b', at: '2026-12-21T10:02:00.000Z',
      staleBefore: '2026-12-21T10:01:00.000Z',
    })).rejects.toThrow(/counter is exhausted/);
    expect(mocks.rows.get(id)?.value).toMatchObject({
      fencingEpoch: Number.MAX_SAFE_INTEGER, attempts: 1, ownerId: base.ownerId,
    });
  });

  it('rejects operation records with a malformed retryable flag', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const id = 'topic-research:operation:' + encodeURIComponent(base.idempotencyKey);
    mocks.rows.set(id, {
      id,
      value: {
        idempotencyKey: base.idempotencyKey, sessionId: base.sessionId,
        cycleNumber: base.cycleNumber, questionId: base.questionId,
        requestHash: base.requestHash, status: 'failed', ownerId: base.ownerId,
        fencingEpoch: 1, attempts: 1, createdAt: base.at, updatedAt: base.at,
        retryable: 'yes',
      },
    });
    await expect(journal.listBySession(base.sessionId)).rejects.toThrow(/corrupted or incompatible/);
  });

  it('rejects idempotency-key collisions and allows explicitly retryable failures', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const first = await journal.acquire(base);
    if (first.kind !== 'acquired') throw new Error('expected acquisition');
    await expect(journal.acquire({ ...base, requestHash: 'different' })).rejects.toThrow(/collision/);
    expect(await journal.fail(base.idempotencyKey, 'worker-a', 1, 'rate limited', true, base.at)).toBe(true);
    const retry = await journal.acquire({
      ...base, ownerId: 'worker-b', at: '2026-12-21T10:02:00.000Z',
      staleBefore: '2026-12-21T10:01:00.000Z',
    });
    expect(retry.kind).toBe('acquired');
    if (retry.kind === 'acquired') {
      expect(retry.record.attempts).toBe(2);
      expect(retry.record.fencingEpoch).toBe(2);
    }
    expect((await journal.listBySession('s1')).length).toBe(1);
  });
  it('rejects unsafe cycle numbers and sequence counters in persisted finalization history', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const prefix = 'topic-research:follow-up:finalization:' + encodeURIComponent(base.sessionId) + ':';
    const headKey = 'topic-research:follow-up:finalization-head:' + encodeURIComponent(base.sessionId);
    const rowKey = prefix + 'unsafe';
    const valid = {
      id: 'unsafe', sessionId: base.sessionId, cycleNumber: 1,
      sequence: 1, finalizedAt: base.at,
    };
    mocks.rows.set(rowKey, {
      id: rowKey, value: { ...valid, cycleNumber: Number.MAX_SAFE_INTEGER + 1 },
    });
    await expect(journal.acquire(base)).rejects.toThrow(/finalization record is corrupted/);

    mocks.rows.set(rowKey, {
      id: rowKey, value: { ...valid, sequence: Number.MAX_SAFE_INTEGER + 1 },
    });
    await expect(journal.acquire(base)).rejects.toThrow(/finalization record is corrupted/);

    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.rows.has(headKey)).toBe(false);
  });

});
