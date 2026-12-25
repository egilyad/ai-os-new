import type {
    BrowserSessionRecord,
    BrowserSessionRegistry as BrowserSessionRegistryPort,
} from '../../contracts/browser-execution';
import { getDexieDb } from '../database-service';

const RECORD_PREFIX = 'browser-session:record:';
const AGENT_PREFIX = 'browser-session:agent:';
const MAX_REASON_LENGTH = 240;

interface KeyValueRow {
    id: string;
    value: unknown;
    createdAt?: number;
}

function recordKey(sessionId: string): string {
    return `${RECORD_PREFIX}${sessionId}`;
}

function agentKey(agentId: string): string {
    return `${AGENT_PREFIX}${agentId}`;
}

function makeSessionId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

function asRecord(value: unknown): BrowserSessionRecord | null {
    if (!value || typeof value !== 'object') return null;
    const candidate = value as Partial<BrowserSessionRecord>;
    if (
        typeof candidate.sessionId !== 'string' ||
        !/^[a-f0-9]{32}$/i.test(candidate.sessionId) ||
        typeof candidate.agentId !== 'string' ||
        !candidate.agentId ||
        !Number.isSafeInteger(candidate.generation) ||
        (candidate.generation ?? 0) < 1 ||
        !['active', 'paused', 'closed', 'expired'].includes(String(candidate.status)) ||
        !Number.isFinite(candidate.createdAt) ||
        !Number.isFinite(candidate.updatedAt)
    ) return null;
    return {
        sessionId: candidate.sessionId,
        generation: candidate.generation!,
        status: candidate.status as BrowserSessionRecord['status'],
        agentId: candidate.agentId,
        createdAt: candidate.createdAt!,
        updatedAt: candidate.updatedAt!,
        ...(typeof candidate.lastTransitionReason === 'string'
            ? { lastTransitionReason: candidate.lastTransitionReason.slice(0, MAX_REASON_LENGTH) }
            : {}),
    };
}

/**
 * Browser session identity and generation fencing.
 *
 * Uses the existing Dexie keyValue table so this addition does not require a
 * database-version migration. Record + agent pointer updates share one
 * IndexedDB read/write transaction, which serializes competing tabs.
 */
export class BrowserSessionRegistry implements BrowserSessionRegistryPort {
    async createOrGetActive(agentId: string): Promise<BrowserSessionRecord> {
        this.assertAgentId(agentId);
        const db = getDexieDb();
        return db.transaction('rw', db.keyValue, async () => {
            const pointer = await db.keyValue.get(agentKey(agentId)) as KeyValueRow | undefined;
            const currentId = typeof pointer?.value === 'string' ? pointer.value : null;
            if (currentId) {
                const row = await db.keyValue.get(recordKey(currentId)) as KeyValueRow | undefined;
                const existing = asRecord(row?.value);
                if (existing?.agentId === agentId && existing.status === 'active') return existing;
            }

            const now = Date.now();
            const record: BrowserSessionRecord = {
                sessionId: makeSessionId(),
                generation: 1,
                status: 'active',
                agentId,
                createdAt: now,
                updatedAt: now,
            };
            await db.keyValue.put({ id: recordKey(record.sessionId), value: record, createdAt: now });
            await db.keyValue.put({ id: agentKey(agentId), value: record.sessionId, createdAt: now });
            return record;
        });
    }

    async get(sessionId: string): Promise<BrowserSessionRecord | null> {
        if (!/^[a-f0-9]{32}$/i.test(sessionId)) return null;
        const row = await getDexieDb().keyValue.get(recordKey(sessionId)) as KeyValueRow | undefined;
        return asRecord(row?.value);
    }

    async getActiveForAgent(agentId: string): Promise<BrowserSessionRecord | null> {
        this.assertAgentId(agentId);
        const db = getDexieDb();
        return db.transaction('r', db.keyValue, async () => {
            const pointer = await db.keyValue.get(agentKey(agentId)) as KeyValueRow | undefined;
            const sessionId = typeof pointer?.value === 'string' ? pointer.value : null;
            if (!sessionId) return null;
            const row = await db.keyValue.get(recordKey(sessionId)) as KeyValueRow | undefined;
            const record = asRecord(row?.value);
            return record?.agentId === agentId && record.status === 'active' ? record : null;
        });
    }

    async advanceGeneration(
        sessionId: string,
        expectedGeneration: number,
        reason: string,
    ): Promise<BrowserSessionRecord> {
        if (!/^[a-f0-9]{32}$/i.test(sessionId)) throw new Error('invalid browser session id');
        if (!Number.isSafeInteger(expectedGeneration) || expectedGeneration < 1) {
            throw new Error('invalid expected browser session generation');
        }
        const db = getDexieDb();
        return db.transaction('rw', db.keyValue, async () => {
            const row = await db.keyValue.get(recordKey(sessionId)) as KeyValueRow | undefined;
            const current = asRecord(row?.value);
            if (!current) throw new Error('browser session not found');
            if (current.status !== 'active') throw new Error('browser session is not active');
            if (current.generation !== expectedGeneration) {
                throw new Error('browser session generation conflict');
            }
            if (current.generation >= Number.MAX_SAFE_INTEGER) {
                throw new Error('browser session generation exhausted');
            }
            const next: BrowserSessionRecord = {
                ...current,
                generation: current.generation + 1,
                updatedAt: Date.now(),
                lastTransitionReason: reason.slice(0, MAX_REASON_LENGTH),
            };
            await db.keyValue.put({
                id: recordKey(sessionId),
                value: next,
                createdAt: current.createdAt,
            });
            return next;
        });
    }

    async close(sessionId: string, reason: string): Promise<void> {
        if (!/^[a-f0-9]{32}$/i.test(sessionId)) throw new Error('invalid browser session id');
        const db = getDexieDb();
        await db.transaction('rw', db.keyValue, async () => {
            const row = await db.keyValue.get(recordKey(sessionId)) as KeyValueRow | undefined;
            const current = asRecord(row?.value);
            if (!current || current.status === 'closed') return;
            if (current.generation >= Number.MAX_SAFE_INTEGER) {
                throw new Error('browser session generation exhausted');
            }
            const next: BrowserSessionRecord = {
                ...current,
                generation: current.generation + 1,
                status: 'closed',
                updatedAt: Date.now(),
                lastTransitionReason: reason.slice(0, MAX_REASON_LENGTH),
            };
            await db.keyValue.put({
                id: recordKey(sessionId),
                value: next,
                createdAt: current.createdAt,
            });
        });
    }

    private assertAgentId(agentId: string): void {
        if (typeof agentId !== 'string' || !agentId.trim() || agentId.length > 160) {
            throw new Error('invalid browser session agent id');
        }
    }
}
