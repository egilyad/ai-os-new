import { describe, expect, it } from 'vitest';
import { RoleLeaseCoordinator, type LeaseStoreAdapter, type WorkerLeaseRecord } from './role-lease-coordinator';

function createMemoryStore(): LeaseStoreAdapter {
  const map = new Map<string, WorkerLeaseRecord>();
  return {
    async getLease(id) { return map.get(id) ?? null; },
    async putLease(record) { map.set(record.experimentId, record); },
    async deleteLease(id) { map.delete(id); },
  };
}

describe('RoleLeaseCoordinator', () => {
  it('blocks another owner until expiry and fences stale owners after takeover', async () => {
    let now = 1_000;
    const coordinator = new RoleLeaseCoordinator(createMemoryStore(), 5_000, () => now);
    const first = await coordinator.acquire('exp-1', 'tab-a');
    expect(first.acquired).toBe(true);
    expect(first.lease?.fencingEpoch).toBe(1);
    const sameOwner = await coordinator.acquire('exp-1', 'tab-a');
    expect(sameOwner).toMatchObject({ acquired: true, lease: { fencingEpoch: 1 } });
    const blocked = await coordinator.acquire('exp-1', 'tab-b');
    expect(blocked).toEqual({ acquired: false, reason: 'held_by_other_owner' });
    now = 10_000;
    const takeover = await coordinator.acquire('exp-1', 'tab-b');
    expect(takeover.lease?.fencingEpoch).toBe(2);
    expect(await coordinator.assertValid('exp-1', 'tab-a', 1)).toBe(false);
    expect(await coordinator.assertValid('exp-1', 'tab-b', 2)).toBe(true);
  });

  it('renews and releases only for the current owner and epoch', async () => {
    let now = 1_000;
    const coordinator = new RoleLeaseCoordinator(createMemoryStore(), 5_000, () => now);
    const acquired = await coordinator.acquire('exp-2', 'tab-a');
    const epoch = acquired.lease!.fencingEpoch;
    now += 2_000;
    expect((await coordinator.renew('exp-2', 'tab-a', epoch)).acquired).toBe(true);
    expect(await coordinator.release('exp-2', 'tab-b', epoch)).toBe(false);
    expect(await coordinator.release('exp-2', 'tab-a', epoch)).toBe(true);
    expect(await coordinator.assertValid('exp-2', 'tab-a', epoch)).toBe(false);
  });
});
