import { afterEach, describe, expect, it } from 'vitest';
import { getDexieDb } from '../database-service';
import { BrowserSessionRegistry } from './browser-session-registry';

const TEST_AGENT = 'browser-session-registry-test-agent';

async function clearTestRows(): Promise<void> {
    const db = getDexieDb();
    await db.open();
    const rows = await db.keyValue.toArray();
    const ids = rows
        .filter((row) =>
            row.id === `browser-session:agent:${TEST_AGENT}` ||
            (row.id.startsWith('browser-session:record:') &&
                typeof row.value === 'object' &&
                row.value !== null &&
                (row.value as { agentId?: unknown }).agentId === TEST_AGENT),
        )
        .map((row) => row.id);
    if (ids.length) await db.keyValue.bulkDelete(ids);
}

describe('BrowserSessionRegistry', () => {
    const registry = new BrowserSessionRegistry();

    afterEach(async () => {
        await clearTestRows();
    });

    it('creates one active session per agent and returns the same identity', async () => {
        const first = await registry.createOrGetActive(TEST_AGENT);
        const second = await registry.createOrGetActive(TEST_AGENT);

        expect(first.sessionId).toMatch(/^[a-f0-9]{32}$/);
        expect(first.generation).toBe(1);
        expect(second).toEqual(first);
        expect(await registry.get(first.sessionId)).toEqual(first);
        expect(await registry.getActiveForAgent(TEST_AGENT)).toEqual(first);
    });

    it('atomically advances generation and rejects stale generation writers', async () => {
        const session = await registry.createOrGetActive(TEST_AGENT);
        const results = await Promise.allSettled([
            registry.advanceGeneration(session.sessionId, 1, 'navigation'),
            registry.advanceGeneration(session.sessionId, 1, 'takeover'),
        ]);

        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
        const current = await registry.get(session.sessionId);
        expect(current?.generation).toBe(2);
        expect(['navigation', 'takeover']).toContain(current?.lastTransitionReason);
    });

    it('fences a closed session and creates a fresh generation-one session', async () => {
        const first = await registry.createOrGetActive(TEST_AGENT);
        await registry.close(first.sessionId, 'completed');

        expect((await registry.get(first.sessionId))?.status).toBe('closed');
        expect(await registry.getActiveForAgent(TEST_AGENT)).toBeNull();

        const next = await registry.createOrGetActive(TEST_AGENT);
        expect(next.sessionId).not.toBe(first.sessionId);
        expect(next.generation).toBe(1);
        await expect(
            registry.advanceGeneration(first.sessionId, 2, 'stale-write'),
        ).rejects.toThrow(/not active/);
    });

    it('rejects invalid identities and stale expected generations', async () => {
        await expect(registry.createOrGetActive('')).rejects.toThrow(/agent id/);
        const session = await registry.createOrGetActive(TEST_AGENT);
        await expect(
            registry.advanceGeneration(session.sessionId, 2, 'stale-context'),
        ).rejects.toThrow(/generation conflict/);
        expect(await registry.get('../invalid')).toBeNull();
    });
});
