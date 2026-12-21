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
  async claim(sessionId: string, updatedAt: string): Promise<SesPersistedSession | null> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + sessionId;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || current.status === 'running' || current.status === 'completed') return null;
      const claimed: SesPersistedSession = { ...current, status: 'running', errorMessage: undefined, updatedAt };
      await db.keyValue.put({ ...row, value: claimed, version: (row.version ?? 0) + 1 });
      return claimed;
    });
  }
  async list(): Promise<readonly SesPersistedSession[]> {
    const rows = await getDexieDb().keyValue.where('id').startsWith(PREFIX).toArray();
    return rows.map((row) => row.value as SesPersistedSession).filter((value) => value && typeof value.id === 'string');
  }
  async claimForRun(sessionId: string, startedAt: string): Promise<SesPersistedSession | null> {
    const db = getDexieDb();
    return db.transaction('rw', db.keyValue, async () => {
      const id = PREFIX + sessionId;
      const row = await db.keyValue.get(id);
      const current = row?.value as SesPersistedSession | undefined;
      if (!row || !current || current.status === 'running' || current.status === 'completed') return null;
      const claimed: SesPersistedSession = {
        ...current,
        status: 'running',
        errorMessage: undefined,
        updatedAt: startedAt,
      };
      await db.keyValue.put({ ...row, value: claimed, version: (row.version ?? 0) + 1 });
      return claimed;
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
