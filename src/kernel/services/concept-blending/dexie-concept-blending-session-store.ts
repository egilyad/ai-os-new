import { getDexieDb } from '../database-service';
import type { ConceptBlendingSession, ConceptBlendingSessionStore } from '../../contracts/concept-blending-pipeline';

const SESSION_PREFIX = 'concept-blending:session:';
const sessionKey = (id: string) => `${SESSION_PREFIX}${id}`;

interface SessionKvRow {
    id: string;
    value: unknown;
    createdAt?: number;
    version?: number;
}

export class DexieConceptBlendingSessionStore implements ConceptBlendingSessionStore {
    async create(session: ConceptBlendingSession): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.keyValue, async () => {
            const id = sessionKey(session.id);
            if (await db.keyValue.get(id)) throw new Error(`Concept Blending session already exists: ${session.id}`);
            await db.keyValue.add({
                id,
                value: session,
                createdAt: Date.parse(session.createdAt) || Date.now(),
                version: 1,
            });
        });
    }

    async get(sessionId: string): Promise<ConceptBlendingSession | null> {
        const row = await getDexieDb().keyValue.get(sessionKey(sessionId)) as SessionKvRow | undefined;
        return row?.value ? row.value as ConceptBlendingSession : null;
    }

    async list(): Promise<ConceptBlendingSession[]> {
        const rows = await getDexieDb().keyValue.toArray() as SessionKvRow[];
        return rows
            .filter((row) => row.id.startsWith(SESSION_PREFIX) && row.value)
            .map((row) => row.value as ConceptBlendingSession)
            .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }

    async saveCheckpoint(session: ConceptBlendingSession, expectedUpdatedAt: string): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.keyValue, async () => {
            const id = sessionKey(session.id);
            const row = await db.keyValue.get(id) as SessionKvRow | undefined;
            if (!row) throw new Error(`Concept Blending session not found: ${session.id}`);
            const current = row.value as ConceptBlendingSession;
            if (current.updatedAt !== expectedUpdatedAt) {
                throw new Error('Concept Blending checkpoint changed in another worker; stale write refused.');
            }
            if (!Number.isFinite(Date.parse(session.updatedAt)) ||
                !Number.isFinite(Date.parse(current.updatedAt)) ||
                Date.parse(session.updatedAt) <= Date.parse(current.updatedAt)) {
                throw new Error('Concept Blending checkpoint revision must advance.');
            }
            if (session.currentPhaseIndex < current.currentPhaseIndex) {
                throw new Error('Stale Concept Blending checkpoint cannot move the phase index backwards.');
            }
            if (current.status === 'completed' && session.status !== 'completed') {
                throw new Error('Completed Concept Blending sessions are immutable.');
            }
            await db.keyValue.put({
                ...row,
                value: session,
                version: (row.version ?? 0) + 1,
            });
        });
    }
}
