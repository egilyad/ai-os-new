import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SuperAgentsDB } from '../dexie-schema';
import { DexieTopicResearchOperationJournal } from './dexie-topic-research-operation-journal';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('../database-service', () => ({
  getDexieDb: () => state.db,
}));

let db: SuperAgentsDB;
beforeEach(async () => {
  db = new SuperAgentsDB();
  state.db = db;
  await db.open();
});
afterEach(async () => {
  await db.delete();
  state.db = null;
});

const base = {
  idempotencyKey: 'trs:v1:restart-session:c1:g1:q1',
  sessionId: 'restart-session',
  cycleNumber: 1,
  questionId: 'q1',
  requestHash: 'stable-request-hash',
  ownerId: 'worker-a',
  at: '2026-12-21T10:00:00.000Z',
  staleBefore: '2026-12-21T09:59:00.000Z',
};

describe('DexieTopicResearchOperationJournal IndexedDB integration', () => {
  it('replays a durable provider result after database restart without reacquiring execution', async () => {
    const journal = new DexieTopicResearchOperationJournal();
    const acquired = await journal.acquire<{ answer: string; sourceIds: string[] }>(base);
    expect(acquired.kind).toBe('acquired');
    if (acquired.kind !== 'acquired') throw new Error('expected initial acquisition');

    const providerResult = { answer: 'Persisted before checkpoint', sourceIds: ['source-1'] };
    expect(await journal.saveResult(
      base.idempotencyKey, 'worker-a', acquired.record.fencingEpoch, providerResult, base.at,
    )).toBe(true);

    await db.close();
    const reopened = new SuperAgentsDB();
    state.db = reopened;
    await reopened.open();
    db = reopened;

    const resumed = await new DexieTopicResearchOperationJournal().acquire<typeof providerResult>({
      ...base,
      ownerId: 'worker-b',
      at: '2026-12-21T10:05:00.000Z',
      staleBefore: '2026-12-21T10:04:00.000Z',
    });
    expect(resumed.kind).toBe('result_ready');
    if (resumed.kind !== 'result_ready') throw new Error('expected durable result replay');
    expect(resumed.record.result).toEqual(providerResult);
    expect(resumed.record.fencingEpoch).toBe(acquired.record.fencingEpoch + 1);

    expect(await new DexieTopicResearchOperationJournal().complete(
      base.idempotencyKey, 'worker-b', resumed.record.fencingEpoch, 'answer:q1:r1',
      '2026-12-21T10:05:00.000Z',
    )).toBe(true);
    const completed = await new DexieTopicResearchOperationJournal().acquire({
      ...base, ownerId: 'worker-c',
    });
    expect(completed.kind).toBe('completed');
    expect(await new DexieTopicResearchOperationJournal().listBySession(base.sessionId)).toHaveLength(1);
  });
  it('refuses to reopen a cycle after its finalization is durably stored', async () => {
    const finalizationId = 'finalized-cycle-1';
    const id = 'topic-research:follow-up:finalization:' +
      encodeURIComponent(base.sessionId) + ':' + encodeURIComponent(finalizationId);
    await db.keyValue.add({
      id,
      value: {
        id: finalizationId,
        sessionId: base.sessionId,
        cycleNumber: base.cycleNumber,
        sequence: 1,
        finalizedAt: base.at,
      },
      createdAt: Date.parse(base.at),
      version: 1,
    });
    const headId = 'topic-research:follow-up:finalization-head:' + encodeURIComponent(base.sessionId);
    await db.keyValue.add({
      id: headId,
      value: { sessionId: base.sessionId, sequence: 1, updatedAt: base.at },
      createdAt: Date.parse(base.at),
      version: 1,
    });

    await expect(new DexieTopicResearchOperationJournal().acquire(base))
      .rejects.toThrow(/cycle is finalized/);
    expect(await db.keyValue.get('topic-research:operation:' +
      encodeURIComponent(base.idempotencyKey))).toBeUndefined();
  });

  it('fails closed when the persisted finalization head is missing or inconsistent', async () => {
    const finalizationId = 'finalized-cycle-corrupt-head';
    const prefix = 'topic-research:follow-up:finalization:' +
      encodeURIComponent(base.sessionId) + ':';
    const id = prefix + encodeURIComponent(finalizationId);
    const headId = 'topic-research:follow-up:finalization-head:' + encodeURIComponent(base.sessionId);
    await db.keyValue.add({
      id,
      value: {
        id: finalizationId,
        sessionId: base.sessionId,
        cycleNumber: base.cycleNumber,
        sequence: 1,
        finalizedAt: base.at,
      },
      createdAt: Date.parse(base.at),
      version: 1,
    });

    await expect(new DexieTopicResearchOperationJournal().acquire(base))
      .rejects.toThrow(/head does not match/);
    expect(await db.keyValue.get('topic-research:operation:' +
      encodeURIComponent(base.idempotencyKey))).toBeUndefined();

    await db.keyValue.add({
      id: headId,
      value: { sessionId: base.sessionId, sequence: 2, updatedAt: base.at },
      createdAt: Date.parse(base.at),
      version: 1,
    });
    await expect(new DexieTopicResearchOperationJournal().acquire(base))
      .rejects.toThrow(/head does not match/);
    expect(await db.keyValue.get('topic-research:operation:' +
      encodeURIComponent(base.idempotencyKey))).toBeUndefined();
  });

});
