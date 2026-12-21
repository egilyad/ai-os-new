import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import { SuperAgentsDB } from '../dexie-schema';
import { DexieTopicResearchSessionStore } from './dexie-topic-research-session-store';
import { TopicResearchSessionService } from './topic-research-session-service';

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

const now = '2026-12-21T10:00:00.000Z';
const createSession = (): TopicResearchSessionRecord => ({
  id: 'trs-durable-1', title: 'Durability test', status: 'ready',
  profile: {
    version: 1, nodes: [{ id: 'profile-a', title: 'Architecture', tags: [] }],
    createdAt: now, updatedAt: now,
  },
  grid: {
    id: 'grid-1', topicTitle: 'Durability test',
    nodes: [{
      id: 'q1', topicId: 'topic-1', profileNodeId: 'profile-a', dimension: 'architecture',
      text: 'Can this session survive a restart?', dependsOn: [], epistemicStatus: 'unresearched',
      executionState: 'pending', disposition: 'none', priority: 0.5,
    }],
    dimensions: ['architecture'], createdAt: now, updatedAt: now,
  },
  answerRevisions: [], sources: [], coverageSnapshots: [], cycles: [],
  revision: 1, createdAt: now, updatedAt: now,
});

describe('DexieTopicResearchSessionStore IndexedDB integration', () => {
  it('persists a session across a database close and reopen', async () => {
    const store = new DexieTopicResearchSessionStore();
    const initial = createSession();
    await store.create(initial);

    await db.close();
    const reopened = new SuperAgentsDB();
    state.db = reopened;
    await reopened.open();

    await expect(new DexieTopicResearchSessionStore().get(initial.id)).resolves.toEqual(initial);
    await expect(new DexieTopicResearchSessionStore().list()).resolves.toEqual([initial]);
    db = reopened;
  });

  it('commits a compare-and-swap checkpoint atomically in IndexedDB', async () => {
    const store = new DexieTopicResearchSessionStore();
    const initial = createSession();
    await store.create(initial);

    const next = {
      ...initial, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z',
    };
    await store.saveCheckpoint(next, 1);
    await expect(store.saveCheckpoint({ ...next, revision: 3 }, 1))
      .rejects.toThrow(/changed in another tab/);
    expect((await store.get(initial.id))?.revision).toBe(2);
  });

  it('recovers a persisted running session after a simulated restart and fences its old owner', async () => {
    const store = new DexieTopicResearchSessionStore();
    const initial = createSession();
    await store.create(initial);
    const claimed = await store.claimForRun(initial.id, now, 'worker-a');
    expect(claimed?.runLease?.fencingEpoch).toBe(1);

    await db.close();
    const reopened = new SuperAgentsDB();
    state.db = reopened;
    await reopened.open();
    db = reopened;

    const recovered = await new DexieTopicResearchSessionStore().recoverRunningSession(
      initial.id, 1, '2026-12-21T10:05:00.000Z', 'worker-b',
    );
    expect(recovered?.runLease?.fencingEpoch).toBe(2);
    expect(await new DexieTopicResearchSessionStore().saveOwned(
      { ...claimed!, revision: claimed!.revision + 1 }, 'worker-a', 1,
    )).toBe(false);
  });
  it('creates and edits a session through the command service and keeps the grid after reopen', async () => {
    const store = new DexieTopicResearchSessionStore();
    const commands = new TopicResearchSessionService(store);
    const created = await commands.createSession({
      id: 'trs-command-integration', gridId: 'grid-command', profileNodeId: 'profile-command',
      title: 'Command integration', topicTitle: 'Durable topic research', at: now,
    });
    const updatedAt = '2026-12-21T10:01:00.000Z';
    const updated = await commands.updateQuestionGrid({
      sessionId: created.id,
      expectedRevision: created.revision,
      at: updatedAt,
      grid: {
        ...created.grid,
        updatedAt,
        nodes: [{
          id: 'q-command',
          topicId: 'profile-command',
          profileNodeId: 'profile-command',
          dimension: 'persistence',
          text: 'Does the edited grid survive a browser restart?',
          dependsOn: [],
          epistemicStatus: 'unresearched',
          executionState: 'pending',
          disposition: 'none',
          priority: 0.5,
        }],
      },
    });
    expect(updated.revision).toBe(2);
    expect(updated.grid.dimensions).toContain('persistence');

    await db.close();
    const reopened = new SuperAgentsDB();
    state.db = reopened;
    await reopened.open();
    db = reopened;

    const persisted = await new DexieTopicResearchSessionStore().get(created.id);
    expect(persisted?.revision).toBe(2);
    expect(persisted?.grid.nodes[0]?.text).toBe('Does the edited grid survive a browser restart?');
    expect(persisted?.grid.dimensions).toContain('persistence');
  });

});
