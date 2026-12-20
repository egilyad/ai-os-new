import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoleExperimentRecord, RoleRunRecord } from '../../contracts/role-stochastic-search';

const state = vi.hoisted(() => ({ db: null as any }));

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
});
