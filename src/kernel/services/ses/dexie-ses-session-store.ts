import type { SesPersistedSession, SesSessionStore } from '../../contracts/ses';
import { getDexieDb } from '../database-service';

const PREFIX = 'ses-session:';

/** Stores SES checkpoints in the existing Dexie keyValue table; no schema migration required. */
export class DexieSesSessionStore implements SesSessionStore {
  async create(session: SesPersistedSession): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + session.id;
      if (await db.keyValue.get(id)) throw new Error(`SES session already exists: ${session.id}`);
      await db.keyValue.add({ id, value: session, createdAt: Date.now(), version: 1 });
    });
  }

  async get(sessionId: string): Promise<SesPersistedSession | null> {
    const row = await getDexieDb().keyValue.get(PREFIX + sessionId);
    return (row?.value as SesPersistedSession | undefined) ?? null;
  }

  async list(): Promise<readonly SesPersistedSession[]> {
    const rows = await getDexieDb().keyValue.where('id').startsWith(PREFIX).toArray();
    return rows.map((row) => row.value as SesPersistedSession)
      .filter((value) => value && typeof value.id === 'string');
  }

  async claimForRun(
    sessionId: string,
    startedAt: string,
    ownerId = 'legacy-owner',
  ): Promise<SesPersistedSession | null> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + sessionId;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || current.status === 'running' || current.status === 'completed') return null;
      const claimed: SesPersistedSession = {
        ...current,
        status: 'running',
        runLease: {
          ownerId,
          fencingEpoch: (current.runLease?.fencingEpoch ?? 0) + 1,
          acquiredAt: startedAt,
        },
        errorMessage: undefined,
        updatedAt: startedAt,
      };
      await db.keyValue.put({ ...row, value: claimed, version: (row.version ?? 0) + 1 });
      return claimed;
    });
  }

  async claimForResume(
    sessionId: string, expectedEpoch: number, config: import('../../contracts/ses').SesConfig,
    startedAt: string, ownerId: string,
  ): Promise<SesPersistedSession | null> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + sessionId;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || (current.status !== 'paused' && current.status !== 'failed') ||
          (current.runLease?.fencingEpoch ?? 0) !== expectedEpoch) return null;
      const claimed: SesPersistedSession = {
        ...current, config, status: 'running', errorMessage: undefined, stopReason: undefined,
        runLease: { ownerId, fencingEpoch: expectedEpoch + 1, acquiredAt: startedAt },
        updatedAt: startedAt,
      };
      await db.keyValue.put({ ...row, value: claimed, version: (row.version ?? 0) + 1 });
      return claimed;
    });
  }

  /**
   * Explicit recovery is intentionally user-triggered rather than time-based:
   * a long provider call or a throttled background tab must not be mistaken for a dead worker.
   * Incrementing the epoch fences every checkpoint from the previous owner.
   */
  async recoverRunningSession(
    sessionId: string,
    expectedEpoch: number,
    startedAt: string,
    ownerId: string,
  ): Promise<SesPersistedSession | null> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + sessionId;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || current.status !== 'running' ||
          (current.runLease?.fencingEpoch ?? 0) !== expectedEpoch) return null;
      const recovered: SesPersistedSession = {
        ...current,
        status: 'running',
        runLease: {
          ownerId,
          fencingEpoch: expectedEpoch + 1,
          acquiredAt: startedAt,
        },
        errorMessage: undefined,
        updatedAt: startedAt,
      };
      await db.keyValue.put({ ...row, value: recovered, version: (row.version ?? 0) + 1 });
      return recovered;
    });
  }

  async saveOwned(
    session: SesPersistedSession,
    ownerId: string,
    fencingEpoch: number,
  ): Promise<boolean> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + session.id;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || current.status !== 'running' ||
          current.runLease?.ownerId !== ownerId ||
          current.runLease?.fencingEpoch !== fencingEpoch ||
          session.runLease?.ownerId !== ownerId ||
          session.runLease?.fencingEpoch !== fencingEpoch) return false;
      await db.keyValue.put({ ...row, value: session, version: (row.version ?? 0) + 1 });
      return true;
    });
  }

  async save(session: SesPersistedSession): Promise<void> {
    const db = getDexieDb();
    await db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + session.id;
      const current = await db.keyValue.get(id);
      if (!current) throw new Error(`SES session not found: ${session.id}`);
      await db.keyValue.put({ ...current, value: session, version: (current.version ?? 0) + 1 });
    });
  }
}
