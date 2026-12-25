import { getDexieDb } from '../services/database-service';
import { rootLogger } from './logger-service';
import type {
    LockResource,
    LockAcquisition,
    LockOptions,
    ILockAcquireResult,
    ILockEvent,
    LockListener,
    IDistributedLock,
} from '../contracts/cross-tab-lock';

const LOGGER = rootLogger.child('DistributedLock');
const LOCK_PREFIX = 'distlock:';
const DEFAULT_TTL = 30_000;
const DEFAULT_RETRY_MS = 500;
const DEFAULT_MAX_RETRIES = 10;

function lockKey(resourceId: LockResource): string {
    return `${LOCK_PREFIX}${resourceId}`;
}

type LockRecord = {
    ownerId: string;
    acquiredAt: number;
    ttl: number;
    heartbeatAt: number;
    fencingToken: number;
};

function parseLockRecord(raw: unknown): LockRecord | null {
    if (!raw || typeof raw !== 'string') return null;
    try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (
            typeof parsed.ownerId !== 'string' ||
            typeof parsed.acquiredAt !== 'number' ||
            typeof parsed.ttl !== 'number' ||
            typeof parsed.heartbeatAt !== 'number'
        ) {
            return null;
        }
        return {
            ownerId: parsed.ownerId,
            acquiredAt: parsed.acquiredAt,
            ttl: parsed.ttl,
            heartbeatAt: parsed.heartbeatAt,
            fencingToken:
                typeof parsed.fencingToken === 'number' && parsed.fencingToken > 0
                    ? parsed.fencingToken
                    : 1,
        };
    } catch {
        return null;
    }
}

function makeRecord(ownerId: string, ttl: number, fencingToken: number): LockRecord {
    const now = Date.now();
    return { ownerId, acquiredAt: now, ttl, heartbeatAt: now, fencingToken };
}

export class DistributedLockService implements IDistributedLock {
    private _ownerId: string;
    private _listeners: LockListener[] = [];
    // 4.6: track TTL per held lock so the auto-heartbeat below can refresh.
    private _heldLocks = new Map<string, { resourceId: LockResource; ttl: number; fencingToken: number }>();
    private _heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    private _unloadHandler: (() => void) | null = null;

    constructor(ownerId?: string) {
        this._ownerId = ownerId ?? `tab-${crypto.randomUUID().slice(0, 8)}`;
        this._ensureUnloadRelease();
    }

    /**
     * P-MED-8: release held locks on tab close. Best-effort — an unload
     * handler cannot await IndexedDB, so the 30s TTL expiry remains the
     * backstop; this just frees peer tabs immediately in the common case
     * instead of leaving "Failed to acquire chat lock" for up to 30s.
     * Guarded for SSR/test environments without window.
     */
    private _ensureUnloadRelease(): void {
        if (
            this._unloadHandler ||
            typeof window === 'undefined' ||
            typeof window.addEventListener !== 'function'
        ) {
            return;
        }
        this._unloadHandler = () => {
            void this._releaseAllOwned().catch(() => {});
        };
        window.addEventListener('beforeunload', this._unloadHandler);
    }

    private async _releaseAllOwned(): Promise<void> {
        const db = getDexieDb();
        for (const [key, info] of [...this._heldLocks]) {
            try {
                await db.transaction('rw', db.keyValue, async () => {
                    const raw = await db.keyValue.get(key);
                    const existing = parseLockRecord(raw?.value);
                    if (
                        existing &&
                        existing.ownerId === this._ownerId &&
                        existing.fencingToken === info.fencingToken
                    ) {
                        await db.keyValue.delete(key);
                    }
                });
            } catch {
                /* best-effort on unload */
            }
            this._heldLocks.delete(key);
            this._notify({
                resourceId: info.resourceId,
                ownerId: this._ownerId,
                action: 'released',
            });
        }
    }

    private _notify(event: ILockEvent): void {
        for (const l of this._listeners) {
            try {
                l(event);
            } catch {
                /* listener isolation */
            }
        }
    }

    // 4.6: the _heartbeatTimer field existed but was never started, so a
    // live tab holding a lock past its TTL silently lost it to takeover.
    // Refresh all held locks every 10s (well under the 30s default TTL);
    // the timer stops itself when nothing is held.
    private _ensureHeartbeat(): void {
        if (this._heartbeatTimer) return;
        this._heartbeatTimer = setInterval(() => {
            void this._beatAll().catch((e) =>
                LOGGER.warn('DistributedLock', 'heartbeat sweep failed', { error: e }),
            );
        }, 10_000);
    }

    private async _beatAll(): Promise<void> {
        if (this._heldLocks.size === 0) {
            if (this._heartbeatTimer) {
                clearInterval(this._heartbeatTimer);
                this._heartbeatTimer = null;
            }
            return;
        }
        for (const [key, info] of this._heldLocks) {
            const ok = await this.heartbeat({
                resourceId: info.resourceId,
                ownerId: this._ownerId,
                acquiredAt: 0,
                ttl: info.ttl,
                heartbeatAt: 0,
                fencingToken: info.fencingToken,
            });
            // heartbeat() already drops taken-over locks + notifies; the
            // extra delete covers paths where it returned false early.
            if (!ok) this._heldLocks.delete(key);
        }
    }

    private async _readLock(
        resourceId: LockResource,
    ): Promise<LockRecord | null> {
        const raw = await getDexieDb().keyValue.get(lockKey(resourceId));
        return parseLockRecord(raw?.value);
    }

    private _isExpired(record: { heartbeatAt: number; ttl: number }): boolean {
        return Date.now() - record.heartbeatAt > record.ttl;
    }

    async acquire(resourceId: LockResource, options?: LockOptions): Promise<ILockAcquireResult> {
        const ttl = options?.ttl ?? DEFAULT_TTL;
        const retryMs = options?.retryMs ?? DEFAULT_RETRY_MS;
        const maxRetries = options?.maxRetries ?? DEFAULT_MAX_RETRIES;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            const result = await this._tryAcquire(resourceId, ttl);
            if (result.lock) return result;
            if (attempt < maxRetries) {
                await new Promise((r) => setTimeout(r, retryMs * (1 + Math.random() * 0.5)));
            } else {
                return result;
            }
        }

        return { lock: null, error: 'Max retries exceeded' };
    }

    private async _tryAcquire(resourceId: LockResource, ttl: number): Promise<ILockAcquireResult> {
        const db = getDexieDb();
        const key = lockKey(resourceId);

        try {
            return await db.transaction('rw', db.keyValue, async () => {
                const raw = await db.keyValue.get(key);
                const existing = parseLockRecord(raw?.value);

                if (existing) {
                    if (existing.ownerId === this._ownerId) {
                        const updated = {
                            ...existing,
                            heartbeatAt: Date.now(),
                        };
                        await db.keyValue.put({ id: key, value: JSON.stringify(updated) });
                        const lock: LockAcquisition = {
                            resourceId,
                            ownerId: this._ownerId,
                            acquiredAt: existing.acquiredAt,
                            ttl: existing.ttl,
                            heartbeatAt: updated.heartbeatAt,
                            fencingToken: existing.fencingToken,
                        };
                        this._heldLocks.set(key, { resourceId, ttl: existing.ttl, fencingToken: existing.fencingToken });
                        this._ensureHeartbeat();
                        return { lock };
                    }

                    if (!this._isExpired(existing)) {
                        return { lock: null, error: 'Resource locked by another tab' };
                    }

                    // Expired — takeover
                    LOGGER.warn('DistributedLock', 'Lock expired, taking over', {
                        resource: resourceId,
                        prevOwner: existing.ownerId,
                    });
                }

                const fencingToken = (existing?.fencingToken ?? 0) + 1;
                const record = makeRecord(this._ownerId, ttl, fencingToken);
                await db.keyValue.put({ id: key, value: JSON.stringify(record) });
                const lock: LockAcquisition = {
                    resourceId,
                    ownerId: this._ownerId,
                    acquiredAt: record.acquiredAt,
                    ttl: record.ttl,
                    heartbeatAt: record.heartbeatAt,
                    fencingToken,
                };
                this._heldLocks.set(key, { resourceId, ttl, fencingToken });
                this._ensureHeartbeat();
                this._notify({
                    resourceId,
                    ownerId: this._ownerId,
                    action: existing ? 'takeover' : 'acquired',
                });
                return { lock };
            });
        } catch (e) {
            return {
                lock: null,
                error: `Lock acquisition failed: ${e instanceof Error ? e.message : String(e)}`,
            };
        }
    }

    async release(lock: LockAcquisition): Promise<void> {
        if (lock.ownerId !== this._ownerId) {
            LOGGER.warn('DistributedLock', 'Cannot release lock owned by another tab', {
                resource: lock.resourceId,
                owner: lock.ownerId,
            });
            return;
        }

        const db = getDexieDb();
        const key = lockKey(lock.resourceId);

        try {
            await db.transaction('rw', db.keyValue, async () => {
                const raw = await db.keyValue.get(key);
                const existing = parseLockRecord(raw?.value);
                if (
                    existing &&
                    existing.ownerId === this._ownerId &&
                    existing.fencingToken === lock.fencingToken
                ) {
                    await db.keyValue.delete(key);
                }
            });
        } catch (e) {
            LOGGER.warn('DistributedLock', 'Release failed', {
                resource: lock.resourceId,
                error: e,
            });
        }

        this._heldLocks.delete(key);
        this._notify({
            resourceId: lock.resourceId,
            ownerId: this._ownerId,
            action: 'released',
        });
    }

    async heartbeat(lock: LockAcquisition): Promise<boolean> {
        if (lock.ownerId !== this._ownerId) return false;
        const db = getDexieDb();
        const key = lockKey(lock.resourceId);

        try {
            return await db.transaction('rw', db.keyValue, async () => {
                const raw = await db.keyValue.get(key);
                const existing = parseLockRecord(raw?.value);
                if (
                    !existing ||
                    existing.ownerId !== this._ownerId ||
                    existing.fencingToken !== lock.fencingToken
                ) {
                    this._heldLocks.delete(key);
                    this._notify({
                        resourceId: lock.resourceId,
                        ownerId: this._ownerId,
                        action: 'expired',
                    });
                    return false;
                }
                const updated = { ...existing, heartbeatAt: Date.now() };
                await db.keyValue.put({ id: key, value: JSON.stringify(updated) });
                return true;
            });
        } catch {
            return false;
        }
    }

    async isFenceValid(lock: LockAcquisition): Promise<boolean> {
        const record = await this._readLock(lock.resourceId);
        return (
            !!record &&
            record.ownerId === lock.ownerId &&
            record.fencingToken === lock.fencingToken &&
            !this._isExpired(record)
        );
    }

    async isLocked(resourceId: LockResource): Promise<boolean> {
        const record = await this._readLock(resourceId);
        if (!record) return false;
        if (this._isExpired(record)) return false;
        return true;
    }

    async getOwner(resourceId: LockResource): Promise<string | null> {
        const record = await this._readLock(resourceId);
        if (!record || this._isExpired(record)) return null;
        return record.ownerId;
    }

    onEvent(listener: LockListener): () => void {
        this._listeners.push(listener);
        return () => {
            this._listeners = this._listeners.filter((l) => l !== listener);
        };
    }

    async destroy(): Promise<void> {
        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }
        if (this._unloadHandler && typeof window !== 'undefined') {
            window.removeEventListener('beforeunload', this._unloadHandler);
            this._unloadHandler = null;
        }
        await this._releaseAllOwned();
        this._listeners = [];
    }
}

let _instance: DistributedLockService | null = null;

export function getDistributedLock(ownerId?: string): DistributedLockService {
    if (!_instance) {
        _instance = new DistributedLockService(ownerId);
    }
    return _instance;
}
