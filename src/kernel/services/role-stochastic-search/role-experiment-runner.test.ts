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
        budget: { maxTotalTokens: 1000 },
    };
}

function setup(response: { content: string; usage?: { totalTokens?: number } } = { content: 'Answer' }) {
    const experiments = new Map<string, RoleExperimentRecord>();
    const runs = new Map<string, RoleRunRecord>();
    const attempts = new Map<string, RoleRunAttempt[]>();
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
            if (!current || (current.status !== 'planned' && current.status !== 'failed')) return undefined;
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
        now: (() => { let value = 1000; return () => value += 100; })(),
        createId: (() => { let value = 0; return () => `id-${++value}`; })(),
    });
    return { runner, store, experiments, runs, attempts, snapshotBuilder, executor };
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

    it('atomically claims a slot so concurrent callers cannot invoke the provider twice', async () => {
        const state = setup();
        const experiment = await state.runner.createExperiment(config());
        const runId = `${experiment.experimentId}:slot:1`;
        let release!: () => void;
        const gate = new Promise<void>((resolve) => { release = resolve; });
        (state.executor.execute as ReturnType<typeof vi.fn>).mockImplementation(async () => {
            await gate;
            return { content: 'single answer', latency: 1, tokens: 1 };
        });

        const first = state.runner.executeRun(runId, new AbortController().signal);
        await Promise.resolve();
        const second = state.runner.executeRun(runId, new AbortController().signal);
        await expect(second).rejects.toThrow('could not be claimed');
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
});
