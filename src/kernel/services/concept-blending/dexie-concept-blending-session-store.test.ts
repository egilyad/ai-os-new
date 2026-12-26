import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
    const rows = new Map<string, Record<string, unknown>>();
    let tail = Promise.resolve();
    return {
        rows,
        get: vi.fn(async (id: string) => rows.get(id)),
        add: vi.fn(async (row: Record<string, unknown>) => {
            if (rows.has(String(row.id))) throw new Error('duplicate key');
            rows.set(String(row.id), structuredClone(row));
        }),
        put: vi.fn(async (row: Record<string, unknown>) => { rows.set(String(row.id), structuredClone(row)); }),
        toArray: vi.fn(async () => [...rows.values()].map((row) => structuredClone(row))),
        transaction: vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<unknown>) => {
            const previous = tail;
            let release!: () => void;
            tail = new Promise<void>((resolve) => { release = resolve; });
            await previous;
            try { return await callback(); }
            finally { release(); }
        }),
    };
});

vi.mock('../database-service', () => ({
    getDexieDb: () => ({
        keyValue: { get: mocks.get, add: mocks.add, put: mocks.put, toArray: mocks.toArray },
        transaction: mocks.transaction,
    }),
}));

import { DexieConceptBlendingSessionStore } from './dexie-concept-blending-session-store';
import type { ConceptBlendingSession } from '../../contracts/concept-blending-pipeline';

function session(id: string, updatedAt = '2026-12-21T10:00:00.000Z'): ConceptBlendingSession {
    return {
        id, goal: 'Blend A and B', inputConcepts: ['A', 'B'],
        providerId: 'openai', modelId: 'model-x',
        currentPhaseIndex: 1, status: 'running',
        phaseOutputs: [{ phase: 'input_space', content: 'mapped', completedAt: updatedAt }],
        candidates: [], createdAt: updatedAt, updatedAt,
    };
}

describe('DexieConceptBlendingSessionStore', () => {
    beforeEach(() => {
        mocks.rows.clear();
        vi.clearAllMocks();
    });

    it('creates, lists and retrieves durable sessions', async () => {
        const store = new DexieConceptBlendingSessionStore();
        const first = session('cb-1');
        const second = session('cb-2', '2026-12-21T11:00:00.000Z');
        await store.create(first);
        await store.create(second);
        expect(await store.get('cb-1')).toEqual(first);
        expect((await store.list()).map((item) => item.id)).toEqual(['cb-2', 'cb-1']);
    });

    it('persists a phase checkpoint and increments the KV version', async () => {
        const store = new DexieConceptBlendingSessionStore();
        const first = session('cb-1');
        await store.create(first);
        const next = { ...first, currentPhaseIndex: 2, updatedAt: '2026-12-21T10:01:00.000Z',
            phaseOutputs: [...first.phaseOutputs, { phase: 'projection' as const, content: 'projected', completedAt: '2026-12-21T10:01:00.000Z' }] };
        await store.saveCheckpoint(next, first.updatedAt);
        expect(await store.get('cb-1')).toEqual(next);
        await expect(store.saveCheckpoint({ ...next, currentPhaseIndex: 3 }, first.updatedAt))
            .rejects.toThrow('changed in another worker');
        expect(mocks.rows.get('concept-blending:session:cb-1')?.version).toBe(2);
    });

    it('rejects duplicate creates and checkpoint writes for missing sessions', async () => {
        const store = new DexieConceptBlendingSessionStore();
        const first = session('cb-1');
        await store.create(first);
        await expect(store.create(first)).rejects.toThrow('already exists');
        await expect(store.saveCheckpoint(session('missing'), first.updatedAt)).rejects.toThrow('not found');
    });
    it('refuses writes with unchanged or older revisions', async () => {
        const store = new DexieConceptBlendingSessionStore();
        const first = session('cb-revision');
        await store.create(first);
        await expect(store.saveCheckpoint(first, first.updatedAt)).rejects.toThrow('revision must advance');
        await expect(store.saveCheckpoint({ ...first, updatedAt: '2026-12-20T00:00:00.000Z' }, first.updatedAt))
            .rejects.toThrow('revision must advance');
        expect(await store.get(first.id)).toEqual(first);
    });
});
