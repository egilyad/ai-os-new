export interface WorkerLeaseRecord {
  readonly experimentId: string;
  readonly ownerId: string;
  readonly fencingEpoch: number;
  readonly acquiredAtMs: number;
  readonly expiresAtMs: number;
}
export interface LeaseAcquireResult {
  readonly acquired: boolean;
  readonly lease?: WorkerLeaseRecord;
  readonly reason?: 'held_by_other_owner' | 'stale_epoch';
}
export interface LeaseStoreAdapter {
  getLease(experimentId: string): Promise<WorkerLeaseRecord | null>;
  putLease(record: WorkerLeaseRecord): Promise<void>;
  deleteLease(experimentId: string): Promise<void>;
  /** Atomic storage-level claim; required by cross-tab durable adapters. */
  tryAcquireLease?(record: WorkerLeaseRecord, nowMs: number): Promise<LeaseAcquireResult>;
  /** Atomic compare-and-set renewal/release for durable adapters. */
  renewLease?(record: WorkerLeaseRecord, expectedOwnerId: string, expectedEpoch: number, nowMs: number): Promise<boolean>;
  releaseLease?(experimentId: string, expectedOwnerId: string, expectedEpoch: number): Promise<boolean>;
}

/** Lease coordinator. Durable multi-tab stores should implement atomic adapter methods. */
export class RoleLeaseCoordinator {
  constructor(
    private readonly store: LeaseStoreAdapter,
    private readonly leaseTtlMs = 30_000,
    private readonly nowMs: () => number = () => Date.now(),
  ) {
    if (!Number.isFinite(leaseTtlMs) || leaseTtlMs < 1) throw new Error('Lease TTL must be positive.');
  }

  async acquire(experimentId: string, ownerId: string): Promise<LeaseAcquireResult> {
    if (!experimentId.trim() || !ownerId.trim()) throw new Error('Experiment and owner IDs are required.');
    const now = this.nowMs();
    const current = await this.store.getLease(experimentId);
    if (current && current.expiresAtMs > now) {
      if (current.ownerId !== ownerId) return { acquired: false, reason: 'held_by_other_owner' };
      // Workers in the same orchestrator share one epoch; reacquiring must not
      // fence sibling workers that are executing other slots concurrently.
      return { acquired: true, lease: current };
    }
    const record: WorkerLeaseRecord = {
      experimentId, ownerId, fencingEpoch: (current?.fencingEpoch ?? 0) + 1,
      acquiredAtMs: now, expiresAtMs: now + this.leaseTtlMs,
    };
    if (this.store.tryAcquireLease) return this.store.tryAcquireLease(record, now);
    await this.store.putLease(record);
    return { acquired: true, lease: record };
  }

  async renew(experimentId: string, ownerId: string, expectedEpoch: number): Promise<LeaseAcquireResult> {
    const now = this.nowMs();
    const current = await this.store.getLease(experimentId);
    if (!current || current.ownerId !== ownerId || current.fencingEpoch !== expectedEpoch || current.expiresAtMs <= now) {
      return { acquired: false, reason: 'stale_epoch' };
    }
    const renewed = { ...current, expiresAtMs: now + this.leaseTtlMs };
    if (this.store.renewLease) {
      const ok = await this.store.renewLease(renewed, ownerId, expectedEpoch, now);
      return ok ? { acquired: true, lease: renewed } : { acquired: false, reason: 'stale_epoch' };
    }
    await this.store.putLease(renewed);
    return { acquired: true, lease: renewed };
  }

  async assertValid(experimentId: string, ownerId: string, expectedEpoch: number): Promise<boolean> {
    const now = this.nowMs();
    const current = await this.store.getLease(experimentId);
    return Boolean(current && current.ownerId === ownerId &&
      current.fencingEpoch === expectedEpoch && current.expiresAtMs > now);
  }

  async release(experimentId: string, ownerId: string, expectedEpoch: number): Promise<boolean> {
    if (this.store.releaseLease) return this.store.releaseLease(experimentId, ownerId, expectedEpoch);
    const current = await this.store.getLease(experimentId);
    if (!current || current.ownerId !== ownerId || current.fencingEpoch !== expectedEpoch) return false;
    // Preserve the last epoch so a subsequent owner cannot reuse it.
    await this.store.putLease({ ...current, expiresAtMs: 0 });
    return true;
  }
}
