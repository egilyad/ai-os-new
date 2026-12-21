import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
    const rows = new Map<string, Record<string, unknown>>();
    let tail = Promise.resolve();
    return {
        rows,
        get: vi.fn(async (id: string) => rows.get(id)),
        put: vi.fn(async (row: Record<string, unknown>) => { rows.set(String(row.id), row); }),
        delete: vi.fn(async (id: string) => { rows.delete(id); }),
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
        keyValue: { get: mocks.get, put: mocks.put, delete: mocks.delete },
        transaction: mocks.transaction,
    }),
}));

import { DexieRoleLeaseStore } from './dexie-role-lease-store';
import type { WorkerLeaseRecord } from './role-lease-coordinator';

function lease(ownerId: string, epoch = 1, expiresAtMs = 2_000): WorkerLeaseRecord {
    return {
        experimentId: 'exp-1',
        ownerId,
        fencingEpoch: epoch,
        acquiredAtMs: 1_000,
        expiresAtMs,
    };
}

describe('DexieRoleLeaseStore', () => {
    beforeEach(() => {
        mocks.rows.clear();
        vi.clearAllMocks();
    });

    it('serializes concurrent claims so exactly one tab acquires the lease', async () => {
        const store = new DexieRoleLeaseStore();
        const results = await Promise.all([
            store.tryAcquireLease(lease('tab-a'), 1_000),
            store.tryAcquireLease(lease('tab-b'), 1_000),
        ]);
        expect(results.filter((result) => result.acquired)).toHaveLength(1);
        expect(results.filter((result) => !result.acquired)).toMatchObject([
            { reason: 'held_by_other_owner' },
        ]);
    });

    it('increments the fencing epoch after expiry and rejects stale renewal', async () => {
        const store = new DexieRoleLeaseStore();
        const first = await store.tryAcquireLease(lease('tab-a'), 1_000);
        expect(first.lease?.fencingEpoch).toBe(1);
        const sameOwner = await store.tryAcquireLease(lease('tab-a', 1, 5_000), 1_500);
        expect(sameOwner).toMatchObject({ acquired: true, lease: { ownerId: 'tab-a', fencingEpoch: 1 } });
        const takeover = await store.tryAcquireLease(lease('tab-b', 1, 6_000), 3_000);
        expect(takeover).toMatchObject({ acquired: true, lease: { ownerId: 'tab-b', fencingEpoch: 2 } });

        expect(await store.renewLease(lease('tab-a', 1, 5_000), 'tab-a', 1, 3_000)).toBe(false);
        expect(await store.renewLease(lease('tab-b', 2, 8_000), 'tab-b', 2, 3_000)).toBe(true);
    });

    it('releases only the matching owner and fencing epoch', async () => {
        const store = new DexieRoleLeaseStore();
        await store.tryAcquireLease(lease('tab-a'), 1_000);
        expect(await store.releaseLease('exp-1', 'tab-b', 1)).toBe(false);
        expect(await store.releaseLease('exp-1', 'tab-a', 1)).toBe(true);
        expect(await store.getLease('exp-1')).toMatchObject({ ownerId: 'tab-a', fencingEpoch: 1, expiresAtMs: 0 });
        const next = await store.tryAcquireLease(lease('tab-b', 1, 5_000), 3_000);
        expect(next).toMatchObject({ acquired: true, lease: { ownerId: 'tab-b', fencingEpoch: 2 } });
    });
});
