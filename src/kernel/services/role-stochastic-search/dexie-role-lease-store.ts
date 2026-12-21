import type { LeaseAcquireResult, LeaseStoreAdapter, WorkerLeaseRecord } from './role-lease-coordinator';
import { getDexieDb } from '../database-service';

const leaseKey = (experimentId: string) => `role-stochastic-search:lease:${experimentId}`;

/** Dexie-backed lease storage. Claims, renewals and releases are atomic across tabs. */
export class DexieRoleLeaseStore implements LeaseStoreAdapter {
  async getLease(experimentId: string): Promise<WorkerLeaseRecord | null> {
    const row = await getDexieDb().keyValue.get(leaseKey(experimentId));
    const value = row?.value as WorkerLeaseRecord | undefined;
    return value && value.experimentId === experimentId ? value : null;
  }

  async putLease(record: WorkerLeaseRecord): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = leaseKey(record.experimentId);
      const current = await db.keyValue.get(id);
      await db.keyValue.put({
        id, value: record, createdAt: current?.createdAt ?? Date.now(),
        version: (current?.version ?? 0) + 1,
      });
    });
  }

  async deleteLease(experimentId: string): Promise<void> {
    await getDexieDb().keyValue.delete(leaseKey(experimentId));
  }

  async tryAcquireLease(record: WorkerLeaseRecord, nowMs: number): Promise<LeaseAcquireResult> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = leaseKey(record.experimentId);
      const row = await db.keyValue.get(id);
      const current = row?.value as WorkerLeaseRecord | undefined;
      if (current && current.expiresAtMs > nowMs) {
        if (current.ownerId !== record.ownerId) {
          return { acquired: false, reason: 'held_by_other_owner' };
        }
        return { acquired: true, lease: current };
      }
      const next: WorkerLeaseRecord = {
        ...record,
        fencingEpoch: Math.max(record.fencingEpoch, (current?.fencingEpoch ?? 0) + 1),
      };
      await db.keyValue.put({
        id, value: next, createdAt: row?.createdAt ?? nowMs,
        version: (row?.version ?? 0) + 1,
      });
      return { acquired: true, lease: next };
    });
  }

  async renewLease(record: WorkerLeaseRecord, expectedOwnerId: string, expectedEpoch: number, nowMs: number): Promise<boolean> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = leaseKey(record.experimentId);
      const row = await db.keyValue.get(id);
      const current = row?.value as WorkerLeaseRecord | undefined;
      if (!row || !current || current.ownerId !== expectedOwnerId ||
          current.fencingEpoch !== expectedEpoch || current.expiresAtMs <= nowMs) return false;
      await db.keyValue.put({ ...row, value: record, version: (row.version ?? 0) + 1 });
      return true;
    });
  }

  async releaseLease(experimentId: string, expectedOwnerId: string, expectedEpoch: number): Promise<boolean> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = leaseKey(experimentId);
      const row = await db.keyValue.get(id);
      const current = row?.value as WorkerLeaseRecord | undefined;
      if (!row || !current || current.ownerId !== expectedOwnerId || current.fencingEpoch !== expectedEpoch) return false;
      // Keep an expired tombstone so fencingEpoch remains monotonic after release.
      await db.keyValue.put({
        ...row,
        value: { ...current, expiresAtMs: 0 },
        version: (row.version ?? 0) + 1,
      });
      return true;
    });
  }
}
