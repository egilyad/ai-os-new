import { beforeEach, describe, expect, it, vi } from 'vitest';

const { db } = vi.hoisted(() => {
    const makeTable = () => {
        const rows = new Map<string, Record<string, unknown>>();
        return {
            rows,
            put: vi.fn(async (record: Record<string, unknown>) => { rows.set(String(record.id), structuredClone(record)); }),
            add: vi.fn(async (record: Record<string, unknown>) => {
                const key = String(record.attemptId ?? record.runId ?? record.experimentId);
                if (rows.has(key)) throw new Error('ConstraintError');
                rows.set(key, structuredClone(record));
            }),
            bulkAdd: vi.fn(async (records: Array<Record<string, unknown>>) => {
                for (const record of records) {
                    const key = String(record.runId);
                    if (rows.has(key)) throw new Error('ConstraintError');
                    rows.set(key, structuredClone(record));
                }
            }),
            get: vi.fn(async (key: string) => {
                const value = rows.get(key);
                return value ? structuredClone(value) : undefined;
            }),
            update: vi.fn(async (key: string, changes: Record<string, unknown>) => {
                const value = rows.get(key);
                if (!value) return 0;
                rows.set(key, { ...value, ...structuredClone(changes) });
                return 1;
            }),
            toArray: vi.fn(async () => [...rows.values()].map((row) => structuredClone(row))),
            orderBy: vi.fn(() => ({
                reverse: () => ({ toArray: async () => [...rows.values()].reverse() }),
            })),
            where: vi.fn((field: string) => ({
                equals: (value: unknown) => ({
                    toArray: async () => [...rows.values()].filter((row) => row[field] === value),
                    sortBy: async (sortField: string) =>
                        [...rows.values()]
                            .filter((row) => row[field] === value)
                            .sort((a, b) => Number(a[sortField]) - Number(b[sortField])),
                }),
            })),
        };
    };
    return {
        db: {
            roleExperiments: makeTable(),
            roleRuns: makeTable(),
            roleRunAttempts: makeTable(),
            keyValue: makeTable(),
            transaction: vi.fn(async (_mode: string, ...args: unknown[]) => {
                const callback = args[args.length - 1];
                if (typeof callback !== 'function') throw new Error('Transaction callback is required.');
                return callback();
            }),
        },
    };
});

vi.mock('../database-service', () => ({ getDexieDb: () => db }));

import { DexieRoleExperimentStore } from './role-experiment-store';
import type { RoleExperimentRecord, RoleRunRecord } from '../../contracts/role-stochastic-search';

const experiment = {
    experimentId: 'exp-1',
    createdAt: '2026-12-20T00:00:00.000Z',
    status: 'created',
    config: {} as RoleExperimentRecord['config'],
    scheduleSnapshot: {} as RoleExperimentRecord['scheduleSnapshot'],
    roleInstructions: [],
    roleDriftDecisions: [],
    analysisVersion: 1,
} satisfies RoleExperimentRecord;

const run = (overrides: Partial<RoleRunRecord> = {}): RoleRunRecord => ({
    runId: 'exp-1:slot:1',
    experimentId: 'exp-1',
    slotSeq: 1,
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
    ...overrides,
});

const putLease = async (ownerId = 'owner', fencingEpoch = 1) => {
    await db.keyValue.put({
        id: 'role-stochastic-search:lease:exp-1',
        value: {
            experimentId: 'exp-1', ownerId, fencingEpoch,
            acquiredAtMs: 0, expiresAtMs: 10_000,
        },
        createdAt: 0,
        version: fencingEpoch,
    });
};
const leaseProof = (ownerId = 'owner', fencingEpoch = 1) => ({
    experimentId: 'exp-1', ownerId, fencingEpoch, nowMs: 100,
});

describe('DexieRoleExperimentStore', () => {
    beforeEach(() => {
        for (const table of [db.roleExperiments, db.roleRuns, db.roleRunAttempts, db.keyValue]) {
            table.rows.clear();
            vi.clearAllMocks();
        }
    });

    it('persists experiment and run records in their dedicated tables', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);

        expect(await store.getExperiment('exp-1')).toMatchObject({ experimentId: 'exp-1' });
        expect(await store.listRuns('exp-1')).toMatchObject([{ runId: 'exp-1:slot:1' }]);
        expect(db.roleExperiments.add).toHaveBeenCalledOnce();
        expect(db.roleRuns.bulkAdd).toHaveBeenCalledOnce();
    });

    it('commits the experiment and complete run plan in one Dexie transaction', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperimentPlan(experiment, [run()]);
        expect(db.transaction).toHaveBeenCalledWith(
            'rw',
            db.roleExperiments,
            db.roleRuns,
            expect.any(Function),
        );
        expect(await store.getExperiment('exp-1')).toMatchObject({ experimentId: 'exp-1' });
        expect(await store.getRun('exp-1:slot:1')).toMatchObject({ experimentId: 'exp-1' });
    });

    it('rejects a plan containing a run from another experiment before writing', async () => {
        const store = new DexieRoleExperimentStore();
        await expect(store.createExperimentPlan(
            experiment,
            [run({ experimentId: 'other-experiment' })],
        )).rejects.toThrow('Every planned run must belong');
        expect(db.roleExperiments.add).not.toHaveBeenCalled();
    });

    it('rejects mixed-experiment run batches and duplicate identities', async () => {
        const store = new DexieRoleExperimentStore();
        await expect(store.createRuns([run(), run({ runId: 'other', experimentId: 'exp-2' })]))
            .rejects.toThrow('exactly one experiment');
        await store.createRuns([run()]);
        await expect(store.createRuns([run()])).rejects.toThrow('ConstraintError');
    });

    it('keeps original query and materialized prompt immutable', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createRuns([run()]);
        await expect(store.updateRun('exp-1:slot:1', { promptSent: 'Changed prompt' }))
            .rejects.toThrow('immutable: promptSent');
        await expect(store.updateRun('exp-1:slot:1', { query: 'Changed query' }))
            .rejects.toThrow('immutable: query');
    });

    it('writes the terminal run and attempt in the same transaction', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        await store.claimRun('exp-1:slot:1', '2026-12-20T10:00:00.000Z', 'claim-1');
        await putLease();
        const attempt = {
            attemptId: 'attempt-1', claimToken: 'claim-1', runId: 'exp-1:slot:1', slotSeq: 1, attemptNo: 1,
            startedAt: '2026-12-20T10:00:00.000Z', finishedAt: '2026-12-20T10:00:01.000Z',
            status: 'succeeded' as const, answer: 'result',
        };
        await store.finishRun(attempt.runId, {
            status: 'succeeded', answer: 'result', finishedAt: attempt.finishedAt,
        }, attempt, leaseProof());
        expect(db.transaction).toHaveBeenCalledWith('rw', db.roleExperiments, db.roleRuns, db.roleRunAttempts, db.keyValue, expect.any(Function));
        expect(await store.getRun(attempt.runId)).toMatchObject({ status: 'succeeded', answer: 'result' });
        expect(await store.listAttempts(attempt.runId)).toMatchObject([{ attemptId: 'attempt-1', status: 'succeeded' }]);
        await expect(store.finishRun(attempt.runId, { status: 'succeeded' }, attempt, leaseProof())).rejects.toThrow('not running');
    });

    it('rejects a completion for another slot', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        await store.claimRun('exp-1:slot:1', '2026-12-20T10:00:00.000Z', 'claim-1');
        await putLease();
        await expect(store.finishRun('exp-1:slot:1', { status: 'failed' }, {
            attemptId: 'attempt-1', claimToken: 'claim-1', runId: 'exp-1:slot:1', slotSeq: 2, attemptNo: 1,
            startedAt: '2026-12-20T10:00:00.000Z', status: 'failed',
        }, leaseProof())).rejects.toThrow('Invalid role run completion');
        expect(await store.getRun('exp-1:slot:1')).toMatchObject({ status: 'running' });
        expect(await store.listAttempts('exp-1:slot:1')).toHaveLength(0);
    });

    it('claims a run once and rejects a second concurrent claim', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        const first = await store.claimRun('exp-1:slot:1', '2026-12-20T10:00:00.000Z', 'claim-1');
        const second = await store.claimRun('exp-1:slot:1', '2026-12-20T10:00:01.000Z', 'claim-2');

        expect(first).toMatchObject({ status: 'running', startedAt: '2026-12-20T10:00:00.000Z' });
        expect(second).toBeUndefined();
        expect(await store.getRun('exp-1:slot:1')).toMatchObject({
            status: 'running',
            startedAt: '2026-12-20T10:00:00.000Z',
        });
    });

    it('opens a stopped experiment for explicit resume only once', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment({ ...experiment, status: 'stopped' });
        expect(await store.resumeStoppedExperiment('exp-1')).toBe(true);
        expect(await store.resumeStoppedExperiment('exp-1')).toBe(false);
        expect((await store.getExperiment('exp-1'))?.status).toBe('created');
        expect(db.roleRuns.update).not.toHaveBeenCalled();
    });

    it('recovers only the expected abandoned claim and fences late completion', async () => {
        const store = new DexieRoleExperimentStore();
        const id = 'exp-1:slot:1';
        const start = '2026-12-20T10:00:00.000Z';
        const end = '2026-12-20T10:01:00.000Z';
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        await store.claimRun(id, start, 'old');
        await putLease();
        expect(await store.recoverAbandonedRun(id, 'other', end, 'recovery')).toBe(false);
        expect(await store.recoverAbandonedRun(id, 'old', end, 'recovery')).toBe(true);
        expect(await store.recoverAbandonedRun(id, 'old', end, 'duplicate')).toBe(false);
        expect(await store.getRun(id)).toMatchObject({ status: 'failed', retryCount: 1 });
        expect(await store.listAttempts(id)).toMatchObject([{ attemptId: 'recovery', status: 'failed', attemptNo: 1 }]);
        await store.claimRun(id, end, 'new');
        await expect(store.finishRun(id, { status: 'succeeded' }, {
            attemptId: 'late', claimToken: 'old', runId: id, slotSeq: 1, attemptNo: 1,
            startedAt: start, status: 'succeeded',
        }, leaseProof())).rejects.toThrow('claim no longer owned');
        expect(await store.getRun(id)).toMatchObject({ status: 'running', claimToken: 'new' });
        expect(await store.listAttempts(id)).toHaveLength(1);
    });

    it('allows an explicitly failed run to be claimed again for retry', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        await store.claimRun('exp-1:slot:1', '2026-12-20T10:00:00.000Z', 'claim-1');
        await store.updateRun('exp-1:slot:1', { status: 'failed', errorText: 'temporary' });
        const retry = await store.claimRun('exp-1:slot:1', '2026-12-20T10:01:00.000Z', 'claim-2');

        expect(retry).toMatchObject({ status: 'running', startedAt: '2026-12-20T10:01:00.000Z' });
    });

    it('allows first answer persistence but prevents replacing a saved answer', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createRuns([run()]);
        await store.updateRun('exp-1:slot:1', { status: 'succeeded', answer: 'First answer' });
        await expect(store.updateRun('exp-1:slot:1', { answer: 'Replacement answer' }))
            .rejects.toThrow('answer is immutable');
        expect(await store.getRun('exp-1:slot:1')).toMatchObject({ answer: 'First answer' });
    });

    it('stores retry attempts independently and in attempt order', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createRuns([run()]);
        await store.createAttempt({
            attemptId: 'attempt-2',
            runId: 'exp-1:slot:1',
            slotSeq: 1,
            attemptNo: 2,
            startedAt: '2026-12-20T00:00:02.000Z',
            status: 'failed',
        });
        await store.createAttempt({
            attemptId: 'attempt-1',
            runId: 'exp-1:slot:1',
            slotSeq: 1,
            attemptNo: 1,
            startedAt: '2026-12-20T00:00:01.000Z',
            status: 'failed',
        });
        expect(await store.listAttempts('exp-1:slot:1')).toMatchObject([
            { attemptNo: 1 },
            { attemptNo: 2 },
        ]);
    });
    it('persists stop intent and rejects subsequent claims', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        expect(await store.requestStop('exp-1')).toBe(true);
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopped');
        expect(await store.claimRun('exp-1:slot:1', experiment.createdAt, 'late')).toBeUndefined();
        expect(await store.requestStop('exp-1')).toBe(false);
    });

    it('preserves stop intent when a worker completes concurrently', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        await store.createRuns([run()]);
        await store.claimRun('exp-1:slot:1', experiment.createdAt, 'worker');
        expect(await store.requestStop('exp-1')).toBe(true);
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopping');
        await store.finalizeExperiment('exp-1', 'completed');
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopping');
        expect(await store.resumeStoppedExperiment('exp-1')).toBe(false);
        expect(await store.recoverAbandonedRun('exp-1:slot:1', 'wrong', experiment.createdAt, 'bad')).toBe(false);
        expect(await store.recoverAbandonedRun('exp-1:slot:1', 'worker', experiment.createdAt, 'recovery')).toBe(true);
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopped');
    });

    it('settles stopping only after the last active claim finishes', async () => {
        const store = new DexieRoleExperimentStore();
        await store.createExperiment(experiment);
        const a = run();
        const b = run({ runId: 'exp-1:slot:2', slotSeq: 2 });
        await store.createRuns([a, b]);
        await store.claimRun(a.runId, experiment.createdAt, 'a');
        await store.claimRun(b.runId, experiment.createdAt, 'b');
        await putLease();
        await store.requestStop('exp-1');
        const finish = async (r: RoleRunRecord, token: string) => store.finishRun(r.runId,
            { status: 'succeeded', answer: 'saved' }, {
                attemptId: token, claimToken: token, runId: r.runId, slotSeq: r.slotSeq,
                attemptNo: 1, startedAt: experiment.createdAt, status: 'succeeded', answer: 'saved',
            }, leaseProof());
        await finish(a, 'a');
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopping');
        await finish(b, 'b');
        expect((await store.getExperiment('exp-1'))?.status).toBe('stopped');
        expect(await store.resumeStoppedExperiment('exp-1')).toBe(true);
    });

});
