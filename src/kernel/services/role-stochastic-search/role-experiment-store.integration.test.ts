import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoleExperimentRecord, RoleRunRecord } from '../../contracts/role-stochastic-search';
import type { RoleRunLeaseProof } from '../../contracts/role-experiment-store';
import type { SuperAgentsDB } from '../dexie-schema';

const state = vi.hoisted(() => ({ db: null as unknown as SuperAgentsDB }));

vi.mock('../database-service', () => ({
    getDexieDb: () => {
        if (!state.db) throw new Error('Test database is not initialized.');
        return state.db;
    },
}));

import { SuperAgentsDB } from '../dexie-schema';
import { DexieRoleExperimentStore } from './role-experiment-store';

const experiment = {
    experimentId: 'indexeddb-exp',
    createdAt: '2026-12-20T00:00:00.000Z',
    status: 'created',
    config: {} as RoleExperimentRecord['config'],
    scheduleSnapshot: {} as RoleExperimentRecord['scheduleSnapshot'],
    roleInstructions: [],
    roleDriftDecisions: [],
    analysisVersion: 1,
} satisfies RoleExperimentRecord;

const makeRun = (slotSeq: number): RoleRunRecord => ({
    runId: `indexeddb-exp:slot:${slotSeq}`,
    experimentId: experiment.experimentId,
    slotSeq,
    roleId: 'role-a',
    roleName: 'Analyst',
    rolePromptHash: 'hash-a',
    agentId: 'agent-a',
    modelId: 'model-a',
    providerId: 'provider-a',
    query: 'Original query',
    promptSent: 'Frozen prompt',
    generationParams: { maxOutputTokens: 100 },
    status: 'planned',
    retryCount: 0,
    manualRerun: false,
});

describe('DexieRoleExperimentStore with independent IndexedDB connections', () => {
    let dbA: SuperAgentsDB;
    let dbB: SuperAgentsDB;

    const onConnection = <T>(db: SuperAgentsDB, operation: () => Promise<T>): Promise<T> => {
        // getDexieDb() is resolved synchronously at the beginning of each store method.
        state.db = db;
        return operation();
    };

    beforeEach(async () => {
        dbA = new SuperAgentsDB();
        dbB = new SuperAgentsDB();
        state.db = dbA;
        await dbA.open();
        await dbB.open();
        await Promise.all([
            dbA.roleExperiments.clear(),
            dbA.roleRuns.clear(),
            dbA.roleRunAttempts.clear(),
            dbA.keyValue.clear(),
        ]);
    });

    afterEach(async () => {
        state.db = null;
        dbA.close();
        dbB.close();
        await dbA.delete();
    });

    it('atomically grants a run claim to only one independent connection', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await onConnection(dbA, () => firstStore.createExperimentPlan(experiment, [makeRun(1)]));

        const claimA = onConnection(dbA, () =>
            firstStore.claimRun('indexeddb-exp:slot:1', '2026-12-20T10:00:00.000Z', 'claim-a'));
        const claimB = onConnection(dbB, () =>
            secondStore.claimRun('indexeddb-exp:slot:1', '2026-12-20T10:00:01.000Z', 'claim-b'));
        const claims = await Promise.all([claimA, claimB]);

        expect(claims.filter(Boolean)).toHaveLength(1);
        expect(claims.filter((claim) => claim === undefined)).toHaveLength(1);
        const persisted = await onConnection(dbB, () => secondStore.getRun('indexeddb-exp:slot:1'));
        expect(persisted?.status).toBe('running');
        expect(['claim-a', 'claim-b']).toContain(persisted?.claimToken);
    });

    it('allows only one resume transition across independent connections', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await onConnection(dbA, () => firstStore.createExperiment({ ...experiment, status: 'stopped' }));

        const resumeA = onConnection(dbA, () => firstStore.resumeStoppedExperiment(experiment.experimentId));
        const resumeB = onConnection(dbB, () => secondStore.resumeStoppedExperiment(experiment.experimentId));
        const results = await Promise.all([resumeA, resumeB]);

        expect(results.filter(Boolean)).toHaveLength(1);
        expect(results.filter((result) => !result)).toHaveLength(1);
        const persisted = await onConnection(dbB, () => secondStore.getExperiment(experiment.experimentId));
        expect(persisted?.status).toBe('created');
    });

    it('persists stop intent across connections and blocks a later claim', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await onConnection(dbA, () => firstStore.createExperimentPlan(experiment, [makeRun(1), makeRun(2)]));

        expect(await onConnection(dbA, () => firstStore.requestStop(experiment.experimentId))).toBe(true);
        expect(await onConnection(dbB, () =>
            secondStore.claimRun('indexeddb-exp:slot:1', experiment.createdAt, 'late-claim')))
            .toBeUndefined();
        const persisted = await onConnection(dbB, () => secondStore.getExperiment(experiment.experimentId));
        expect(persisted?.status).toBe('stopped');
    });
    const putLease = async (ownerId: string, fencingEpoch: number, expiresAtMs = 20_000) => {
        const lease = {
            experimentId: experiment.experimentId, ownerId, fencingEpoch,
            acquiredAtMs: 1_000, expiresAtMs,
        };
        await dbA.keyValue.put({
            id: `role-stochastic-search:lease:${experiment.experimentId}`,
            value: lease, createdAt: 1_000, version: fencingEpoch,
        });
    };
    const proof = (ownerId: string, fencingEpoch: number, nowMs = 2_000): RoleRunLeaseProof => ({
        experimentId: experiment.experimentId, ownerId, fencingEpoch, nowMs,
    });

    it('fences a stale worker after recovery and a new claim', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        const runId = 'indexeddb-exp:slot:1';
        await onConnection(dbA, () => firstStore.createExperimentPlan(experiment, [makeRun(1)]));

        const workerA = await onConnection(dbA, () =>
            firstStore.claimRun(runId, '2026-12-20T10:00:00.000Z', 'claim-a'));
        expect(workerA?.claimToken).toBe('claim-a');
        await putLease('tab-a', 1);

        expect(await onConnection(dbB, () =>
            secondStore.recoverAbandonedRun(runId, 'claim-a', '2026-12-20T10:01:00.000Z', 'recovery-a')))
            .toBe(true);

        const workerB = await onConnection(dbB, () =>
            secondStore.claimRun(runId, '2026-12-20T10:02:00.000Z', 'claim-b'));
        expect(workerB?.claimToken).toBe('claim-b');
        await putLease('tab-b', 2);

        const staleAttempt = {
            attemptId: 'late-a',
            claimToken: 'claim-a',
            runId,
            slotSeq: 1,
            attemptNo: 2,
            startedAt: '2026-12-20T10:00:00.000Z',
            finishedAt: '2026-12-20T10:03:00.000Z',
            status: 'succeeded' as const,
            answer: 'stale worker answer',
        };
        await expect(onConnection(dbA, () => firstStore.finishRun(runId, {
            status: 'succeeded',
            finishedAt: staleAttempt.finishedAt,
            answer: staleAttempt.answer,
        }, staleAttempt, proof('tab-a', 1, 3_000)))).rejects.toThrow('lease lost');

        const afterStaleFinish = await onConnection(dbB, () => secondStore.getRun(runId));
        expect(afterStaleFinish?.status).toBe('running');
        expect(afterStaleFinish?.claimToken).toBe('claim-b');
        expect(afterStaleFinish?.answer).toBeUndefined();

        const currentAttempt = {
            ...staleAttempt,
            attemptId: 'finish-b',
            claimToken: 'claim-b',
            attemptNo: 2,
            startedAt: '2026-12-20T10:02:00.000Z',
            answer: 'current worker answer',
        };
        await onConnection(dbB, () => secondStore.finishRun(runId, {
            status: 'succeeded',
            finishedAt: currentAttempt.finishedAt,
            answer: currentAttempt.answer,
        }, currentAttempt, proof('tab-b', 2, 3_000)));

        const persisted = await onConnection(dbA, () => firstStore.getRun(runId));
        const attempts = await onConnection(dbA, () => firstStore.listAttempts(runId));
        expect(persisted?.status).toBe('succeeded');
        expect(persisted?.claimToken).toBe('claim-b');
        expect(persisted?.answer).toBe('current worker answer');
        expect(attempts.map((attempt) => attempt.attemptId)).toEqual(['recovery-a', 'finish-b']);
        expect(attempts.some((attempt) => attempt.attemptId === 'late-a')).toBe(false);
    });

    it('rejects completion when a running record has no valid owner token', async () => {
        const store = new DexieRoleExperimentStore();
        const runId = 'indexeddb-exp:slot:1';
        await onConnection(dbA, () => store.createExperimentPlan(experiment, [makeRun(1)]));
        await onConnection(dbA, () => dbA.roleRuns.update(runId, { status: 'running' }));
        await putLease('tab-a', 1);

        await expect(onConnection(dbA, () => store.finishRun(runId, {
            status: 'succeeded',
            answer: 'must not persist',
        }, {
            attemptId: 'missing-owner',
            runId,
            slotSeq: 1,
            attemptNo: 1,
            startedAt: experiment.createdAt,
            status: 'succeeded',
            answer: 'must not persist',
        }, proof('tab-a', 1)))).rejects.toThrow('claim no longer owned');

        expect((await onConnection(dbA, () => store.getRun(runId)))?.answer).toBeUndefined();
        expect(await onConnection(dbA, () => store.listAttempts(runId))).toHaveLength(0);
    });

});
