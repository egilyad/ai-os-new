import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const records = new Map<string, Record<string, unknown>>();
  return {
    records,
    get: vi.fn(async (id: string) => records.get(id)),
    add: vi.fn(async (row: Record<string, unknown>) => {
      const id = String(row.id);
      if (records.has(id)) throw new Error('ConstraintError');
      records.set(id, row);
    }),
    put: vi.fn(async (row: Record<string, unknown>) => {
      records.set(String(row.id), row);
    }),
  };
});

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: {
      get: mocks.get,
      add: mocks.add,
      put: mocks.put,
      where: (_index: string) => ({
        startsWith: (prefix: string) => ({
          toArray: async () => [...mocks.records.values()].filter((row) => String(row.id).startsWith(prefix)),
        }),
      }),
    },
    transaction: async (_mode: string, _table: unknown, callback: () => Promise<unknown>) => callback(),
  }),
}));

import type { SesPersistedSession } from '../../contracts/ses';
import { DexieSesSessionStore } from './dexie-ses-session-store';

const session: SesPersistedSession = {
  id: 'ses-1',
  config: {
    targetCount: 2, maxAttemptsPerStep: 2, maxTotalAttempts: 4, maxHistoryItems: 3,
    minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
  },
  execution: {
    question: 'Find distinct retrieval methods.',
    provider: 'openai', model: 'model-a', maxTokens: 512,
    requestsPerMinute: 30, tokensPerMinute: 20_000,
  },
  status: 'created',
  accepted: [],
  attempts: [],
  totalAttempts: 0,
  rejectedDuplicates: 0,
  createdAt: '2026-12-21T10:00:00.000Z',
  updatedAt: '2026-12-21T10:00:00.000Z',
};

describe('DexieSesSessionStore', () => {
  beforeEach(() => {
    mocks.records.clear();
    vi.clearAllMocks();
  });

  it('creates, reads and lists only SES-prefixed checkpoint rows', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    await expect(store.get('ses-1')).resolves.toEqual(session);
    await expect(store.list()).resolves.toEqual([session]);
    expect(mocks.records.has('ses-session:ses-1')).toBe(true);
  });

  it('rejects duplicate session IDs', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    await expect(store.create(session)).rejects.toThrow();
  });

  it('atomically claims a non-running session and fences a second claimant', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    const first = await store.claimForRun('ses-1', '2026-12-21T10:01:00.000Z');
    const second = await store.claimForRun('ses-1', '2026-12-21T10:02:00.000Z');

    expect(first).toMatchObject({ id: 'ses-1', status: 'running', updatedAt: '2026-12-21T10:01:00.000Z' });
    expect(second).toBeNull();
    expect(await store.get('ses-1')).toMatchObject({ status: 'running' });
  });

  it('fences the previous tab after explicit stale-session recovery', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    const first = await store.claimForRun('ses-1', '2026-12-21T10:01:00.000Z', 'tab-a');
    expect(first?.runLease).toMatchObject({ ownerId: 'tab-a', fencingEpoch: 1 });

    const recovered = await store.recoverRunningSession(
      'ses-1', 1, '2026-12-21T10:10:00.000Z', 'tab-b',
    );
    expect(recovered?.runLease).toMatchObject({ ownerId: 'tab-b', fencingEpoch: 2 });
    expect(await store.saveOwned(
      { ...first!, totalAttempts: 1 }, 'tab-a', 1,
    )).toBe(false);
    expect(await store.saveOwned(
      { ...recovered!, totalAttempts: 2 }, 'tab-b', 2,
    )).toBe(true);
    expect(await store.get('ses-1')).toMatchObject({
      status: 'running', totalAttempts: 2,
      runLease: { ownerId: 'tab-b', fencingEpoch: 2 },
    });
  });

  it('claims a resumed budget only once for the expected epoch', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    const first = await store.claimForRun('ses-1', '2026-12-21T10:01:00.000Z', 'tab-a');
    await store.saveOwned({ ...first!, status: 'paused' }, 'tab-a', 1);
    const config = { ...session.config, maxTotalAttempts: 8 };
    const resumed = await store.claimForResume('ses-1', 1, config, '2026-12-21T10:02:00.000Z', 'tab-b');
    expect(resumed).toMatchObject({ status: 'running', config, runLease: { ownerId: 'tab-b', fencingEpoch: 2 } });
    expect(await store.claimForResume('ses-1', 1, session.config, '2026-12-21T10:03:00.000Z', 'tab-c')).toBeNull();
    expect(await store.saveOwned({ ...first!, status: 'failed' }, 'tab-a', 1)).toBe(false);
    await store.saveOwned({ ...resumed!, status: 'paused' }, 'tab-b', 2);
    expect(await store.claimForResume('ses-1', 1, session.config, '2026-12-21T10:04:00.000Z', 'tab-c')).toBeNull();
    expect(await store.get('ses-1')).toMatchObject({ status: 'paused', config });
  });

  it('saves checkpoints with a monotonically increasing row version', async () => {
    const store = new DexieSesSessionStore();
    await store.create(session);
    await store.save({ ...session, status: 'paused', totalAttempts: 1 });
    await store.save({ ...session, status: 'paused', totalAttempts: 2 });

    const row = mocks.records.get('ses-session:ses-1');
    expect(row?.version).toBe(3);
    expect(await store.get('ses-1')).toMatchObject({ status: 'paused', totalAttempts: 2 });
  });
});
