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

describe('DexieRoleExperimentStore with real IndexedDB', () => {
    let db: SuperAgentsDB;

    beforeEach(async () => {
        db = new SuperAgentsDB();
        state.db = db;
        await db.open();
        await Promise.all([
            db.roleExperiments.clear(),
            db.roleRuns.clear(),
            db.roleRunAttempts.clear(),
        ]);
    });

    afterEach(async () => {
        state.db = null;
        db.close();
        await db.delete();
    });

    it('atomically grants a run claim to only one concurrent store caller', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await firstStore.createExperimentPlan(experiment, [makeRun(1)]);

        const claims = await Promise.all([
            firstStore.claimRun('indexeddb-exp:slot:1', '2026-12-20T10:00:00.000Z', 'claim-a'),
            secondStore.claimRun('indexeddb-exp:slot:1', '2026-12-20T10:00:01.000Z', 'claim-b'),
        ]);

        expect(claims.filter(Boolean)).toHaveLength(1);
        expect(claims.filter((claim) => claim === undefined)).toHaveLength(1);
        const persisted = await firstStore.getRun('indexeddb-exp:slot:1');
        expect(persisted?.status).toBe('running');
        expect(['claim-a', 'claim-b']).toContain(persisted?.claimToken);
    });

    it('allows only one concurrent resume transition and preserves it in IndexedDB', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await firstStore.createExperiment({ ...experiment, status: 'stopped' });

        const results = await Promise.all([
            firstStore.resumeStoppedExperiment(experiment.experimentId),
            secondStore.resumeStoppedExperiment(experiment.experimentId),
        ]);

        expect(results.filter(Boolean)).toHaveLength(1);
        expect(results.filter((result) => !result)).toHaveLength(1);
        expect((await firstStore.getExperiment(experiment.experimentId))?.status).toBe('created');
    });

    it('persists stop intent and blocks claims from another store instance', async () => {
        const firstStore = new DexieRoleExperimentStore();
        const secondStore = new DexieRoleExperimentStore();
        await firstStore.createExperimentPlan(experiment, [makeRun(1), makeRun(2)]);

        expect(await firstStore.requestStop(experiment.experimentId)).toBe(true);
        expect(await secondStore.claimRun('indexeddb-exp:slot:1', experiment.createdAt, 'late-claim'))
            .toBeUndefined();
        expect((await secondStore.getExperiment(experiment.experimentId))?.status).toBe('stopped');
    });
});
