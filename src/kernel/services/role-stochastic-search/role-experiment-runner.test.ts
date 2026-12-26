import { describe, expect, it, vi } from 'vitest';
import type { IRoleExperimentStore } from '../../contracts/role-experiment-store';
import type {
    RoleExperimentRecord,
    RoleRunAttempt,
    RoleRunRecord,
} from '../../contracts/role-stochastic-search';
import type { RoleSnapshotBuilder } from './role-snapshot-builder';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import { RoleExperimentRunner } from './role-experiment-runner';
import { RoleLeaseCoordinator, type LeaseStoreAdapter, type WorkerLeaseRecord } from './role-lease-coordinator';

function config() {
    return {
        agentId: 'agent-a',
        modelId: 'model-a',
        providerId: 'provider-a',
        query: '  Preserve my exact query.  ',
        roleIds: ['role-a', 'role-b'],
        totalRuns: 2,
        scheduleMode: 'round_robin' as const,
        generation: { maxOutputTokens: 128, temperature: 0.2 },
        runner: { concurrency: 1, rpmLimit: 10, tpmLimit: 10000 },
        budget: { maxTotalTokens: 100_000 } as import('../../contracts/role-stochastic-search').RoleExperimentConfig['budget'],
    };
}

function createMemoryLeaseStore(): LeaseStoreAdapter {
    const leases = new Map<string, WorkerLeaseRecord>();
    return {
        getLease: async (id) => leases.get(id) ?? null,
        putLease: async (record) => { leases.set(record.experimentId, record); },
        deleteLease: async (id) => { leases.delete(id); },
        tryAcquireLease: async (record, nowMs) => {
            const current = leases.get(record.experimentId);
            if (current && current.expiresAtMs > nowMs) {
                if (current.ownerId !== record.ownerId) return { acquired: false, reason: 'held_by_other_owner' };
                return { acquired: true, lease: current };
            }
            const next = {
                ...record,
                fencingEpoch: Math.max(record.fencingEpoch, (current?.fencingEpoch ?? 0) + 1),
            };
            leases.set(record.experimentId, next);
            return { acquired: true, lease: next };
        },
        renewLease: async (record, ownerId, epoch, nowMs) => {
            const current = leases.get(record.experimentId);
            if (!current || current.ownerId !== ownerId || current.fencingEpoch !== epoch || current.expiresAtMs <= nowMs) return false;
            leases.set(record.experimentId, record);
            return true;
        },
        releaseLease: async (id, ownerId, epoch) => {
            const current = leases.get(id);
            if (!current || current.ownerId !== ownerId || current.fencingEpoch !== epoch) return false;
            leases.set(id, { ...current, expiresAtMs: 0 });
            return true;
        },
    };
}

function setup(response: { content: string; usage?: { totalTokens?: number } } = { content: 'Answer' }) {
    const experiments = new Map<string, RoleExperimentRecord>();
    const runs = new Map<string, RoleRunRecord>();
    const attempts = new Map<string, RoleRunAttempt[]>();
    const now = (() => { let value = 1000; return () => value += 100; })();
    const leaseStore = createMemoryLeaseStore();
    const leaseCoordinator = new RoleLeaseCoordinator(leaseStore, 30_000, now);
    const store: IRoleExperimentStore = {
        createExperiment: async (record) => { experiments.set(record.experimentId, record); },
        createExperimentPlan: async (record, plannedRuns) => {
            experiments.set(record.experimentId, record);
            for (const run of plannedRuns) runs.set(run.runId, run);
        },
        getExperiment: async (id) => experiments.get(id),
        listExperiments: async () => [...experiments.values()],
        updateExperiment: async (id, changes) => {
            const current = experiments.get(id);
            if (current) experiments.set(id, { ...current, ...changes });
        },
        pauseForRoleDrift: async (id, detection) => {
            const current = experiments.get(id);
            if (!current || !['created', 'running'].includes(current.status)) return false;
            experiments.set(id, { ...current, status: 'paused_role_drift', pendingRoleDrift: detection });
            return true;
        },
        resolveRoleDrift: async (id, decision, plan) => {
            const current = experiments.get(id), pending = current?.pendingRoleDrift;
            if (!current || current.status !== 'paused_role_drift' || !pending ||
                pending.roleId !== decision.roleId || pending.oldHash !== decision.oldHash ||
                pending.newHash !== decision.newHash || pending.detectedAtSlot !== decision.detectedAtSlot) return false;
            if ([...runs.values()].some((run) => run.experimentId === id && run.status === 'running')) return false;
            if (decision.action === 'switch_to_new') {
                if (!plan?.roleInstruction || !plan.plannedRuns) throw new Error('missing replacement plan');
                for (const replacement of plan.plannedRuns) runs.set(replacement.runId, replacement);
                const roleInstructions = current.roleInstructions.filter((entry) => entry.roleId !== decision.roleId);
                roleInstructions.push(plan.roleInstruction);
                experiments.set(id, { ...current, roleInstructions, roleDriftDecisions: [...current.roleDriftDecisions, decision], pendingRoleDrift: undefined, status: 'created' });
            } else experiments.set(id, { ...current, roleDriftDecisions: [...current.roleDriftDecisions, decision], pendingRoleDrift: undefined, status: decision.action === 'stop_experiment' ? 'stopped' : 'created' });
            return true;
        },
        requestStop: async (id) => {
            const current = experiments.get(id);
            if (!current || !['created', 'running'].includes(current.status)) return false;
            experiments.set(id, { ...current, status: current.status === 'created' ? 'stopped' : 'stopping' });
            return true;
        },
        finalizeExperiment: async (id, status) => {
            const current = experiments.get(id);
            if (current && ['created', 'running', 'stopping'].includes(current.status))
                experiments.set(id, { ...current, status: current.status === 'stopping' ? 'stopped' : status });
        },
        resumeStoppedExperiment: async (id) => {
            const current = experiments.get(id);
            if (!current || current.status !== 'stopped') return false;
            experiments.set(id, { ...current, status: 'created' });
            return true;
        },
        createRuns: async (records) => { for (const record of records) runs.set(record.runId, record); },
        getRun: async (id) => runs.get(id),
        claimRun: async (id, startedAt, claimToken) => {
            const current = runs.get(id);
            const experiment = current && experiments.get(current.experimentId);
            if (!experiment || !['created', 'running', 'completed', 'completed_with_errors'].includes(experiment.status)) return undefined;
            if (!current || (current.status !== 'planned' && current.status !== 'failed')) return undefined;
            if (experiment.status === 'created') experiments.set(experiment.experimentId, { ...experiment, status: 'running' });
            const claimed = { ...current, status: 'running' as const, claimToken, startedAt, finishedAt: undefined, errorText: undefined };
            runs.set(id, claimed);
            return claimed;
        },
        recoverAbandonedRun: async () => false,
        listRuns: async (id) => [...runs.values()].filter((run) => run.experimentId === id),
        updateRun: async (id, changes) => {
            const current = runs.get(id);
            if (!current) throw new Error('missing run');
            runs.set(id, { ...current, ...changes });
        },
        finishRun: async (id, changes, attempt) => {
            const current = runs.get(id);
            if (!current || current.status !== 'running') throw new Error('not running');
            runs.set(id, { ...current, ...changes });
            attempts.set(id, [...(attempts.get(id) ?? []), attempt]);
        },
        createAttempt: async (attempt) => {
            attempts.set(attempt.runId, [...(attempts.get(attempt.runId) ?? []), attempt]);
        },
        listAttempts: async (id) => attempts.get(id) ?? [],
    };
    const snapshotBuilder = {
        build: vi.fn(async (_agentId: string, roleId: string | null) => ({
            agentId: 'agent-a',
            agentName: 'Agent A',
            agentSystemPrompt: 'Agent system prompt',
            provider: 'provider-a',
            model: 'model-a',
            roleId,
            roleName: roleId ?? 'Agent baseline',
            roleSystemPrompt: roleId ? `Instruction ${roleId}` : '',
            rolePromptHash: roleId ? `hash-${roleId}` : 'baseline-hash',
            roleMetadataVersion: 'v1',
            capturedAt: 1,
        })),
    } as unknown as RoleSnapshotBuilder;
    const executor = { execute: vi.fn(async () => ({ ...response, latency: 10, tokens: 5 })) } as unknown as Pick<StochasticRunExecutor, 'execute'>;
    const runner = new RoleExperimentRunner({
        store,
        snapshotBuilder,
        executor,
        leaseCoordinator,
        ownerId: 'tab-a',
        now,
        createId: (() => { let value = 0; return () => `id-${++value}`; })(),
    });
    return { runner, store, experiments, runs, attempts, snapshotBuilder, executor, leaseStore, now };
}

describe('RoleExperimentRunner', () => {
    it('freezes config and persists every materialized slot before execution', async () => {
        const state = setup();
        const input = config();
        const experiment = await state.runner.createExperiment(input);
        input.query = 'mutated after create';

        expect(Object.isFrozen(experiment.config)).toBe(true);
        expect(experiment.config.query).toBe('  Preserve my exact query.  ');
        expect([...state.runs.values()]).toHaveLength(2);
        expect([...state.runs.values()].map((run) => run.status)).toEqual(['planned', 'planned']);
        expect([...state.runs.values()][0].promptSent).toContain('  Preserve my exact query.  ');
        expect(state.snapshotBuilder.build).toHaveBeenCalledTimes(2);
    });

    it('executes a persisted slot using its frozen prompt and persists answer and attempt', async () => {
        const state = setup({ content: 'Frozen result', usage: { totalTokens: 42 } });
        const experiment = await state.runner.createExperiment(config());
        const runId = `${experiment.experimentId}:slot:1`;
        const result = await state.runner.executeRun(runId, new AbortController().signal);

        expect(result.status).toBe('succeeded');
        expect(result.answer).toBe('Frozen result');
        expect(result.usage?.totalTokens).toBe(42);
        expect(state.attempts.get(runId)).toMatchObject([{ attemptNo: 1, status: 'succeeded' }]);
        expect(state.executor.execute).toHaveBeenCalledWith(expect.objectContaining({
            provider: 'provider-a',
            model: 'model-a',
            messages: expect.arrayContaining([
                { role: 'user', content: '  Preserve my exact query.  ' },
            ]),
        }));
    });

    it('records failed attempts and leaves the original prompt available for retry', async () => {
        const state = setup();
        (state.executor.execute as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('provider unavailable'));
        const experiment = await state.runner.createExperiment(config());
        const runId = `${experiment.experimentId}:slot:1`;

        await expect(state.runner.executeRun(runId, new AbortController().signal))
            .rejects.toThrow('provider unavailable');
        expect((await state.store.getRun(runId))?.status).toBe('failed');
        expect((await state.store.getRun(runId))?.retryCount).toBe(1);
        expect(state.attempts.get(runId)).toMatchObject([{ attemptNo: 1, status: 'failed' }]);
        expect((await state.store.getRun(runId))?.promptSent).toContain('Preserve my exact query');
    });

    it('pauses before provider execution when a frozen role prompt has drifted', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        (state.snapshotBuilder.build as ReturnType<typeof vi.fn>).mockImplementation(
            async (_agentId: string, roleId: string | null) => ({
                agentId: 'agent-a',
                agentName: 'Agent A',
                agentSystemPrompt: 'Agent system prompt',
                provider: 'provider-a',
                model: 'model-a',
                roleId,
                roleName: roleId ?? 'Agent baseline',
                roleSystemPrompt: roleId ? `Updated instruction ${roleId}` : '',
                rolePromptHash: roleId === 'role-a' ? 'changed-hash' : `hash-${roleId}`,
                roleMetadataVersion: 'v2',
                capturedAt: 2,
            }),
        );

        const summary = await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        const persisted = await state.store.getExperiment(experiment.experimentId);

        expect(state.executor.execute).not.toHaveBeenCalled();
        expect(summary.notStarted).toBe(2);
        expect(persisted?.status).toBe('paused_role_drift');
        expect(persisted?.pendingRoleDrift).toMatchObject({
            roleId: 'role-a',
            oldHash: 'hash-role-a',
            newHash: 'changed-hash',
            detectedAtSlot: 1,
        });
        expect((await state.store.listRuns(experiment.experimentId)).every((run) => run.status === 'planned')).toBe(true);
    });

    it('keeps the frozen snapshot only after an explicit keep_snapshot decision', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        (state.snapshotBuilder.build as ReturnType<typeof vi.fn>).mockImplementation(async (_agentId: string, roleId: string | null) => ({
            agentId: 'agent-a', agentName: 'Agent A', agentSystemPrompt: 'Agent system prompt',
            provider: 'provider-a', model: 'model-a', roleId, roleName: roleId ?? 'Agent baseline',
            roleSystemPrompt: roleId ? `Updated instruction ${roleId}` : '',
            rolePromptHash: roleId === 'role-a' ? 'changed-hash' : `hash-${roleId}`,
            roleMetadataVersion: 'v2', capturedAt: 2,
        }));
        await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(await state.runner.resolveRoleDrift(experiment.experimentId, 'keep_snapshot')).toBe(true);
        const resumed = await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(resumed.succeeded).toBe(2);
        expect((await state.store.getExperiment(experiment.experimentId))?.roleDriftDecisions).toMatchObject([
            { action: 'keep_snapshot', decidedBy: 'user', roleId: 'role-a' },
        ]);
    });

    it('switches remaining planned slots to the newly accepted role snapshot', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        (state.snapshotBuilder.build as ReturnType<typeof vi.fn>).mockImplementation(async (_agentId: string, roleId: string | null) => ({
            agentId: 'agent-a', agentName: 'Agent A', agentSystemPrompt: 'Agent system prompt',
            provider: 'provider-a', model: 'model-a', roleId, roleName: roleId ?? 'Agent baseline',
            roleSystemPrompt: roleId ? `Updated instruction ${roleId}` : '',
            rolePromptHash: roleId === 'role-a' ? 'changed-hash' : `hash-${roleId}`,
            roleMetadataVersion: 'v2', capturedAt: 2,
        }));
        await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(await state.runner.resolveRoleDrift(experiment.experimentId, 'switch_to_new')).toBe(true);
        const run = await state.store.getRun(`${experiment.experimentId}:slot:1`);
        expect(run?.rolePromptHash).toBe('changed-hash');
        expect(run?.promptSent).toContain('Updated instruction role-a');
        expect((await state.store.getExperiment(experiment.experimentId))?.status).toBe('created');
    });

    it('stops a drift-paused experiment only after an explicit stop decision', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        (state.snapshotBuilder.build as ReturnType<typeof vi.fn>).mockImplementation(async (_agentId: string, roleId: string | null) => ({
            agentId: 'agent-a', agentName: 'Agent A', agentSystemPrompt: 'Agent system prompt',
            provider: 'provider-a', model: 'model-a', roleId, roleName: roleId ?? 'Agent baseline',
            roleSystemPrompt: roleId ? `Updated instruction ${roleId}` : '',
            rolePromptHash: roleId === 'role-a' ? 'changed-hash' : `hash-${roleId}`,
            roleMetadataVersion: 'v2', capturedAt: 2,
        }));
        await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(await state.runner.resolveRoleDrift(experiment.experimentId, 'stop_experiment')).toBe(true);
        expect((await state.store.getExperiment(experiment.experimentId))?.status).toBe('stopped');
        expect(state.executor.execute).not.toHaveBeenCalled();
    });

    it('never exceeds the configured concurrency while executing the experiment', async () => {
        const state = setup();
        const input = config();
        input.totalRuns = 4;
        input.runner.concurrency = 2;
        const experiment = await state.runner.createExperiment(input);
        let active = 0;
        let maximum = 0;
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            active += 1;
            maximum = Math.max(maximum, active);
            await Promise.resolve();
            await Promise.resolve();
            active -= 1;
            return { content: 'parallel answer', latency: 1, tokens: 1 };
        });

        const summary = await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(maximum).toBe(2);
        expect(summary).toEqual({ succeeded: 4, failed: 0, cancelled: 0, notStarted: 0 });
        expect((await state.store.getExperiment(experiment.experimentId))?.status).toBe('completed');
    });

    it('stops before provider work and persists budget_exhausted when a reservation cannot fit', async () => {
        const state = setup();
        const input = config();
        input.budget = { maxTotalTokens: 10, maxInputTokens: 1_000, maxOutputTokens: 1_000 };
        const experiment = await state.runner.createExperiment(input);
        const summary = await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        const persisted = await state.store.getExperiment(experiment.experimentId);
        expect(state.executor.execute).not.toHaveBeenCalled();
        expect(summary.notStarted).toBe(2);
        expect(persisted?.status).toBe('budget_exhausted');
        expect(persisted?.budgetExceededReason).toBe('max_total_tokens');
    });

    it('atomically claims a slot so concurrent callers cannot invoke the provider twice', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        const runId = `${experiment.experimentId}:slot:1`;
        let release!: () => void;
        let markStarted!: () => void;
        const gate = new Promise<void>((resolve) => { release = resolve; });
        const started = new Promise<void>((resolve) => { markStarted = resolve; });
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            markStarted();
            await gate;
            return { content: 'single answer', latency: 1, tokens: 1 };
        });

        const first = state.runner.executeRun(runId, new AbortController().signal);
        await started;
        const second = state.runner.executeRun(runId, new AbortController().signal);
        await expect(second).rejects.toThrow(/already running|could not be claimed/);
        release();
        await first;
        expect(state.executor.execute).toHaveBeenCalledOnce();
    });

    it('stops scheduling new slots after cancellation and leaves them planned', async () => {
        const state = setup();
        const input = config();
        input.totalRuns = 4;
        input.runner.concurrency = 1;
        const experiment = await state.runner.createExperiment(input);
        const controller = new AbortController();
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            controller.abort();
            throw new Error('aborted');
        });

        const summary = await state.runner.executeExperiment(experiment.experimentId, controller.signal);
        expect(state.executor.execute).toHaveBeenCalledOnce();
        expect(summary.cancelled).toBe(1);
        expect(summary.notStarted).toBe(3);
        expect((await state.store.getExperiment(experiment.experimentId))?.status).toBe('stopped');
    });

    it('resumes only planned slots without repeating successful or failed slots', async () => {
        const state = setup();
        const input = config();
        input.totalRuns = 4;
        const experiment = await state.runner.createExperiment(input);
        const ids = [...state.runs.keys()];
        await state.store.updateRun(ids[0], { status: 'succeeded', answer: 'saved' });
        await state.store.updateRun(ids[1], { status: 'failed' });
        await state.store.updateRun(ids[2], { status: 'cancelled' });
        await state.store.updateExperiment(experiment.experimentId, { status: 'stopped' });
        const result = await state.runner.resumeExperiment(experiment.experimentId, new AbortController().signal);
        expect(result).toEqual({ succeeded: 2, failed: 1, cancelled: 1, notStarted: 0 });
        expect(state.executor.execute).toHaveBeenCalledOnce();
        expect((await state.store.getRun(ids[0]))?.answer).toBe('saved');
    });

    it('refuses resume while a running claim is unresolved', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        const id = `${experiment.experimentId}:slot:1`;
        await state.store.claimRun(id, new Date(0).toISOString(), 'worker');
        await state.store.updateExperiment(experiment.experimentId, { status: 'stopped' });
        await expect(state.runner.resumeExperiment(experiment.experimentId, new AbortController().signal))
            .rejects.toThrow('Resolve running claims');
        expect(state.executor.execute).not.toHaveBeenCalled();
    });

    it('retries a failed slot only on explicit request', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        const id = `${experiment.experimentId}:slot:1`;
        await state.store.updateRun(id, { status: 'failed' });
        const result = await state.runner.retryFailedRun(id, new AbortController().signal);
        expect(result.status).toBe('succeeded');
        await expect(state.runner.retryFailedRun(id, new AbortController().signal)).rejects.toThrow('Only a failed');
        expect(state.executor.execute).toHaveBeenCalledOnce();
    });

    it('prevents duplicate provider calls when two tabs launch the same experiment', async () => {
        const state = setup();
        const input = config();
        input.totalRuns = 6;
        input.runner.concurrency = 2;
        const experiment = await state.runner.createExperiment(input);
        let active = 0;
        let maximum = 0;
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            active += 1;
            maximum = Math.max(maximum, active);
            await Promise.resolve();
            await Promise.resolve();
            active -= 1;
            return { content: 'shared launch result', latency: 1, tokens: 1 };
        });

        const secondRunner = new RoleExperimentRunner({
            store: state.store,
            snapshotBuilder: {} as RoleSnapshotBuilder,
            executor: state.executor,
            leaseCoordinator: new RoleLeaseCoordinator(state.leaseStore, 30_000, state.now),
            ownerId: 'tab-b',
        });
        let markStarted!: () => void;
        const started = new Promise<void>((resolve) => { markStarted = resolve; });
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            markStarted();
            active += 1;
            maximum = Math.max(maximum, active);
            await Promise.resolve();
            await Promise.resolve();
            active -= 1;
            return { content: 'shared launch result', latency: 1, tokens: 1 };
        });
        const first = state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        await started;
        await expect(secondRunner.executeExperiment(experiment.experimentId, new AbortController().signal))
            .rejects.toThrow('leased by another worker');
        const result = await first;

        expect(result.succeeded).toBe(6);
        expect(state.executor.execute).toHaveBeenCalledTimes(6);
        expect((await state.store.listRuns(experiment.experimentId)).every((run) => run.status === 'succeeded')).toBe(true);
        expect(maximum).toBeLessThanOrEqual(2);
    });

    it('allows only one concurrent resume transition for a stopped experiment', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        await state.store.updateExperiment(experiment.experimentId, { status: 'stopped' });
        const secondRunner = new RoleExperimentRunner({
            store: state.store,
            snapshotBuilder: {} as RoleSnapshotBuilder,
            executor: state.executor,
            leaseCoordinator: new RoleLeaseCoordinator(state.leaseStore, 30_000, state.now),
            ownerId: 'tab-b',
        });

        const outcomes = await Promise.allSettled([
            state.runner.resumeExperiment(experiment.experimentId, new AbortController().signal),
            secondRunner.resumeExperiment(experiment.experimentId, new AbortController().signal),
        ]);

        expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
        expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toHaveLength(1);
        expect(state.executor.execute).toHaveBeenCalledTimes(2);
    });

    it('does not call the provider when an experiment is stopped', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        await state.store.updateExperiment(experiment.experimentId, { status: 'stopped' });
        await expect(state.runner.executeRun(
            `${experiment.experimentId}:slot:1`,
            new AbortController().signal,
        )).rejects.toThrow('not executable');
        expect(state.executor.execute).not.toHaveBeenCalled();
    });
    it('stops scheduling after durable stop without aborting an in-flight provider', async () => {
        const state = setup();
        const input = config();
        input.totalRuns = 4;
        const experiment = await state.runner.createExperiment(input);
        const getRun = vi.spyOn(state.store, 'getRun');
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            await state.runner.requestStop(experiment.experimentId);
            return { content: 'late result', latency: 1, tokens: 1 };
        });
        const summary = await state.runner.executeExperiment(experiment.experimentId, new AbortController().signal);
        expect(summary).toEqual({ succeeded: 1, failed: 0, cancelled: 0, notStarted: 3 });
        expect(state.executor.execute).toHaveBeenCalledOnce();
        // The scheduler observes the persisted stop before even inspecting slot 2.
        expect(getRun).toHaveBeenCalledOnce();
        expect((await state.store.getExperiment(experiment.experimentId))?.status).toBe('stopped');
    });

});
