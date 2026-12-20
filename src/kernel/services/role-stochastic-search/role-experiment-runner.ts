import type { IRoleExperimentStore } from '../../contracts/role-experiment-store';
import type {
    FrozenRoleExperimentConfig,
    RoleExperimentConfig,
    RoleExperimentRecord,
    RoleRunAttempt,
    RoleRunRecord,
    RoleInstructionsSnapshotEntry,
} from '../../contracts/role-stochastic-search';
import { freezeRoleExperimentConfig } from '../../contracts/role-stochastic-search';
import type { AdapterMessage } from '../../contracts/provider-adapter';
import { RoleSnapshotBuilder, RoleApplier } from './role-snapshot-builder';
import { RoleSchedulePlanner } from './role-schedule-planner';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';

export interface RoleExperimentRunnerDeps {
    store: IRoleExperimentStore;
    snapshotBuilder: RoleSnapshotBuilder;
    executor: Pick<StochasticRunExecutor, 'execute'>;
    schedulePlanner?: RoleSchedulePlanner;
    roleApplier?: RoleApplier;
    now?: () => number;
    createId?: () => string;
}

function iso(now: () => number): string {
    return new Date(now()).toISOString();
}

function estimateTokens(value: string): number {
    // Conservative character-based estimate; provider usage replaces this estimate
    // in persisted run records after execution.
    return Math.max(1, Math.ceil(value.length / 3));
}

/**
 * First execution vertical slice for Role Stochastic Search.
 * It freezes the experiment, materializes every scheduled prompt and persists
 * planned slots before any provider call is made.
 */
export class RoleExperimentRunner {
    private readonly planner: RoleSchedulePlanner;
    private readonly applier: RoleApplier;
    private readonly now: () => number;
    private readonly createId: () => string;

    constructor(private readonly deps: RoleExperimentRunnerDeps) {
        this.planner = deps.schedulePlanner ?? new RoleSchedulePlanner();
        this.applier = deps.roleApplier ?? new RoleApplier();
        this.now = deps.now ?? Date.now;
        this.createId = deps.createId ?? (() => globalThis.crypto.randomUUID());
    }

    async createExperiment(input: RoleExperimentConfig): Promise<RoleExperimentRecord> {
        const config: FrozenRoleExperimentConfig = freezeRoleExperimentConfig(input);
        const scheduleSnapshot = this.planner.build(config);
        const uniqueRoleIds = [...new Set(
            scheduleSnapshot.slots.map((slot) => slot.roleId).filter((id): id is string => id !== null),
        )];

        const roleSnapshots = new Map<string, Awaited<ReturnType<RoleSnapshotBuilder['build']>>>();
        for (const roleId of uniqueRoleIds) {
            roleSnapshots.set(roleId, await this.deps.snapshotBuilder.build(config.agentId, roleId, {
                provider: config.providerId,
                model: config.modelId,
            }));
        }
        const baseline = scheduleSnapshot.slots.some((slot) => slot.roleId === null)
            ? await this.deps.snapshotBuilder.build(config.agentId, null, {
                  provider: config.providerId,
                  model: config.modelId,
              })
            : undefined;

        const roleInstructions: RoleInstructionsSnapshotEntry[] = [...roleSnapshots.values()].map(
            (snapshot) => ({
                roleId: snapshot.roleId!,
                name: snapshot.roleName,
                instruction: snapshot.roleSystemPrompt,
                ...(snapshot.roleMetadataVersion !== undefined
                    ? { version: snapshot.roleMetadataVersion }
                    : {}),
                promptHash: snapshot.rolePromptHash,
            }),
        );

        const experimentId = this.createId();
        const runs: RoleRunRecord[] = scheduleSnapshot.slots.map((slot) => {
            const snapshot = slot.roleId === null ? baseline : roleSnapshots.get(slot.roleId);
            if (!snapshot) throw new Error(`No frozen role snapshot for slot ${slot.slotSeq}.`);
            const messages = this.applier.apply(snapshot, config.query);
            const promptSent = JSON.stringify(messages);
            return {
                runId: `${experimentId}:slot:${slot.slotSeq}`,
                experimentId,
                slotSeq: slot.slotSeq,
                roleId: slot.roleId,
                roleName: snapshot.roleName,
                ...(snapshot.roleMetadataVersion !== undefined
                    ? { roleVersion: snapshot.roleMetadataVersion }
                    : {}),
                rolePromptHash: snapshot.rolePromptHash,
                agentId: snapshot.agentId,
                modelId: snapshot.model,
                providerId: snapshot.provider,
                query: config.query,
                promptSent,
                generationParams: { ...config.generation },
                status: 'planned',
                retryCount: 0,
                manualRerun: false,
            };
        });

        const record: RoleExperimentRecord = {
            experimentId,
            createdAt: iso(this.now),
            status: 'created',
            config,
            scheduleSnapshot,
            roleInstructions,
            roleDriftDecisions: [],
            analysisVersion: 1,
        };

        // The experiment and its complete slot plan are one Dexie transaction.
        await this.deps.store.createExperimentPlan(record, runs);
        return record;
    }

    /** Inspect persisted running slots; this does not imply that their workers are dead. */
    async listRecoveryCandidates(experimentId: string): Promise<RoleRunRecord[]> {
        return (await this.deps.store.listRuns(experimentId)).filter((run) => run.status === 'running');
    }

    /** Call only after explicitly establishing that the previous worker is abandoned.
     * Recovery never invokes the provider or automatically retries the slot.
     */
    async recoverAbandonedRun(runId: string, expectedClaimToken: string | undefined): Promise<boolean> {
        return this.deps.store.recoverAbandonedRun(runId, expectedClaimToken, iso(this.now), this.createId());
    }

    /** Persist stop intent across tabs. Abort the local controller separately
     * to interrupt local in-flight requests; remote requests may still finish.
     */
    async requestStop(experimentId: string): Promise<boolean> {
        return this.deps.store.requestStop(experimentId);
    }

    /** Resume only planned slots. Failed/cancelled slots are never retried implicitly. */
    async resumeExperiment(experimentId: string, signal: AbortSignal) {
        if (signal.aborted) throw new Error('Resume was aborted before execution.');
        const candidates = await this.listRecoveryCandidates(experimentId);
        if (candidates.length) throw new Error('Resolve running claims before resuming.');
        if (!(await this.deps.store.resumeStoppedExperiment(experimentId))) {
            throw new Error('Only a stopped experiment can be resumed.');
        }
        return this.executeExperiment(experimentId, signal);
    }

    /** Retry a failed slot explicitly, using its original frozen prompt. */
    async retryFailedRun(runId: string, signal: AbortSignal): Promise<RoleRunRecord> {
        const run = await this.deps.store.getRun(runId);
        if (!run || run.status !== 'failed') throw new Error('Only a failed run can be retried.');
        return this.executeRun(runId, signal);
    }

    async executeExperiment(experimentId: string, signal: AbortSignal): Promise<{
        succeeded: number;
        failed: number;
        cancelled: number;
        notStarted: number;
    }> {
        const experiment = await this.deps.store.getExperiment(experimentId);
        if (!experiment) throw new Error(`Role experiment not found: ${experimentId}`);
        if (['stopping', 'stopped', 'cancelled', 'paused_role_drift'].includes(experiment.status)) {
            throw new Error(`Role experiment is not executable in status ${experiment.status}.`);
        }
        const runs = await this.deps.store.listRuns(experimentId);
        let cursor = 0;
        const worker = async () => {
            while (!signal.aborted) {
                // Re-read durable lifecycle state between slots. A stop request from
                // another tab must drain current claims without walking the remaining queue.
                const latestExperiment = await this.deps.store.getExperiment(experimentId);
                if (
                    !latestExperiment ||
                    ['stopping', 'stopped', 'cancelled', 'paused_role_drift'].includes(latestExperiment.status)
                ) return;

                const index = cursor++;
                if (index >= runs.length) return;
                const run = runs[index];
                // Batch execution does not implicitly retry failed or cancelled slots.
                if (run.status !== 'planned') continue;
                try {
                    await this.executeRun(run.runId, signal);
                } catch (error) {
                    if (signal.aborted) return;
                }
            }
        };
        const workerCount = Math.min(experiment.config.runner.concurrency, runs.length);
        await Promise.all(Array.from({ length: workerCount }, () => worker()));

        const finalRuns = await this.deps.store.listRuns(experimentId);
        const succeeded = finalRuns.filter((run) => run.status === 'succeeded').length;
        const failed = finalRuns.filter((run) => run.status === 'failed').length;
        const cancelled = finalRuns.filter((run) => run.status === 'cancelled').length;
        const notStarted = finalRuns.filter((run) => run.status === 'planned').length;
        const stillRunning = finalRuns.some((run) => run.status === 'running');
        const status = signal.aborted || stillRunning
            ? 'stopped'
            : notStarted > 0 || cancelled > 0
              ? 'stopped'
              : failed > 0
                ? 'completed_with_errors'
                : 'completed';
        await this.deps.store.finalizeExperiment(experimentId, status);
        return { succeeded, failed, cancelled, notStarted };
    }

    async executeRun(runId: string, signal: AbortSignal): Promise<RoleRunRecord> {
        const existing = await this.deps.store.getRun(runId);
        if (!existing) throw new Error(`Role run not found: ${runId}`);
        if (existing.status === 'succeeded') return existing;
        if (existing.status === 'running') throw new Error(`Role run is already running: ${runId}`);
        if (existing.status === 'cancelled') throw new Error(`Cancelled role run cannot be resumed: ${runId}`);
        if (signal.aborted) throw new Error('Role run was aborted before execution.');

        const experiment = await this.deps.store.getExperiment(existing.experimentId);
        if (!experiment) throw new Error(`Role experiment not found: ${existing.experimentId}`);
        if (['stopping', 'stopped', 'cancelled', 'paused_role_drift'].includes(experiment.status)) {
            throw new Error(`Role experiment is not executable in status ${experiment.status}.`);
        }

        const startedAt = iso(this.now);
        const claimToken = this.createId();
        const run = await this.deps.store.claimRun(runId, startedAt, claimToken);
        if (!run) {
            const latest = await this.deps.store.getRun(runId);
            if (latest?.status === 'succeeded') return latest;
            throw new Error(`Role run could not be claimed (status: ${latest?.status ?? 'missing'}): ${runId}`);
        }
        const messages = JSON.parse(run.promptSent) as AdapterMessage[];
        const attemptNo = (await this.deps.store.listAttempts(runId)).length + 1;
        const attemptId = this.createId();

        let response: Awaited<ReturnType<StochasticRunExecutor['execute']>>;
        try {
            response = await this.deps.executor.execute({
                messages,
                provider: run.providerId,
                model: run.modelId,
                estimatedTokens: estimateTokens(run.promptSent) + experiment.config.generation.maxOutputTokens,
                requestsPerMinute: experiment.config.runner.rpmLimit,
                tokensPerMinute: experiment.config.runner.tpmLimit,
                signal,
                options: {
                    temperature: experiment.config.generation.temperature,
                    topP: experiment.config.generation.topP,
                    maxTokens: experiment.config.generation.maxOutputTokens,
                    cacheScope: { agentId: run.agentId, role: run.roleId ?? 'baseline' },
                },
            });

        } catch (error) {
            const finishedAt = iso(this.now);
            const errorText = error instanceof Error ? error.message : String(error);
            await this.deps.store.finishRun(runId, {
                status: signal.aborted ? 'cancelled' : 'failed',
                finishedAt,
                durationMs: Math.max(0, this.now() - Date.parse(startedAt)),
                errorText,
                retryCount: run.retryCount + 1,
            }, {
                attemptId, claimToken, runId, slotSeq: run.slotSeq, attemptNo, startedAt, finishedAt,
                status: signal.aborted ? 'cancelled' : 'failed', errorText,
            });
            throw error;
        }

        const finishedAt = iso(this.now);
        const updated: RoleRunRecord = {
            ...run,
            status: 'succeeded',
            startedAt,
            finishedAt,
            durationMs: Math.max(0, this.now() - Date.parse(startedAt)),
            answer: response.content,
            usage: response.usage,
        };
        const attempt: RoleRunAttempt = {
            attemptId, claimToken, runId, slotSeq: run.slotSeq, attemptNo, startedAt, finishedAt,
            status: 'succeeded', answer: response.content,
        };
        await this.deps.store.finishRun(runId, {
            status: updated.status,
            finishedAt: updated.finishedAt,
            durationMs: updated.durationMs,
            answer: updated.answer,
            usage: updated.usage,
        }, attempt);
        return updated;
    }
}
