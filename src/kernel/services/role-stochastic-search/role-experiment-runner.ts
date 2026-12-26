import type { IRoleExperimentStore, RoleRunLeaseProof } from '../../contracts/role-experiment-store';
import type {
    FrozenRoleExperimentConfig,
    RoleExperimentConfig,
    RoleExperimentRecord,
    RoleRunAttempt,
    RoleRunRecord,
    RoleInstructionsSnapshotEntry,
    RoleDriftAction,
} from '../../contracts/role-stochastic-search';
import { freezeRoleExperimentConfig } from '../../contracts/role-stochastic-search';
import type { AdapterMessage } from '../../contracts/provider-adapter';
import { RoleSnapshotBuilder, RoleApplier, detectRolePromptDrift } from './role-snapshot-builder';
import { RoleSchedulePlanner } from './role-schedule-planner';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import { RoleBudgetTracker, type RoleBudgetUsage } from './role-budget-tracker';
import { RoleLeaseCoordinator, type WorkerLeaseRecord } from './role-lease-coordinator';

export interface RoleExperimentRunnerDeps {
    store: IRoleExperimentStore;
    snapshotBuilder: RoleSnapshotBuilder;
    executor: Pick<StochasticRunExecutor, 'execute'>;
    leaseCoordinator: RoleLeaseCoordinator;
    ownerId?: string;
    schedulePlanner?: RoleSchedulePlanner;
    roleApplier?: RoleApplier;
    now?: () => number;
    createId?: () => string;
}

interface RunExecutionContext {
    lease: WorkerLeaseRecord;
    budgetTracker: RoleBudgetTracker;
}

export class RolePromptDriftError extends Error {
    constructor(readonly roleId: string, readonly slotSeq: number) {
        super(`Role instructions changed during experiment; paused before slot ${slotSeq}.`);
        this.name = 'RolePromptDriftError';
    }
}

export class RoleBudgetExceededError extends Error {
    constructor(readonly reason: string) {
        super(`Role experiment budget exhausted: ${reason}`);
        this.name = 'RoleBudgetExceededError';
    }
}

export class RoleLeaseLostError extends Error {
    constructor(experimentId: string) {
        super(`Role experiment lease lost; refusing to commit stale worker output: ${experimentId}`);
        this.name = 'RoleLeaseLostError';
    }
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
 * Role Stochastic Search orchestration. The experiment lease serializes owners
 * across tabs; per-run claim tokens and the lease fencing epoch jointly guard
 * result writes. Budget reservations are shared synchronously by all workers.
 */
export class RoleExperimentRunner {
    private readonly planner: RoleSchedulePlanner;
    private readonly applier: RoleApplier;
    private readonly now: () => number;
    private readonly createId: () => string;
    private readonly ownerId: string;
    private readonly activeExperiments = new Set<string>();

    constructor(private readonly deps: RoleExperimentRunnerDeps) {
        this.planner = deps.schedulePlanner ?? new RoleSchedulePlanner();
        this.applier = deps.roleApplier ?? new RoleApplier();
        this.now = deps.now ?? Date.now;
        this.createId = deps.createId ?? (() => globalThis.crypto.randomUUID());
        this.ownerId = deps.ownerId ?? this.createId();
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
            budgetUsage: { runs: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0 },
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

    /** Resolve a role-drift pause after previous workers have released their lease. */
    async resolveRoleDrift(experimentId: string, action: RoleDriftAction): Promise<boolean> {
        const experiment = await this.deps.store.getExperiment(experimentId);
        const pending = experiment?.pendingRoleDrift;
        if (!experiment || experiment.status !== 'paused_role_drift' || !pending) {
            throw new Error('Experiment has no pending role-drift decision.');
        }
        const acquired = await this.deps.leaseCoordinator.acquire(experimentId, this.ownerId);
        if (!acquired.acquired || !acquired.lease) {
            throw new Error('Role experiment is still owned by an active worker; decide after it releases the lease.');
        }
        const lease = acquired.lease;
        try {
            const runs = await this.deps.store.listRuns(experimentId);
            if (runs.some((run) => run.status === 'running')) throw new Error('Resolve running slot claims before deciding role drift.');
            const decision = {
                roleId: pending.roleId, oldHash: pending.oldHash, newHash: pending.newHash,
                detectedAtSlot: pending.detectedAtSlot, action, decidedBy: 'user' as const,
            };
            if (action !== 'switch_to_new') return await this.deps.store.resolveRoleDrift(experimentId, decision);
            if (pending.newHash === 'unavailable') throw new Error('The changed role is unavailable and cannot be applied.');
            const snapshot = await this.deps.snapshotBuilder.build(experiment.config.agentId, pending.roleId, {
                provider: experiment.config.providerId, model: experiment.config.modelId,
            });
            if (snapshot.rolePromptHash !== pending.newHash) {
                throw new Error('The role changed again after detection. Refresh the drift decision before switching.');
            }
            const plannedRuns = runs.filter((run) => run.roleId === pending.roleId && run.status === 'planned').map((run) => ({
                ...run, roleName: snapshot.roleName, roleVersion: snapshot.roleMetadataVersion,
                rolePromptHash: snapshot.rolePromptHash,
                promptSent: JSON.stringify(this.applier.apply(snapshot, run.query)),
            }));
            const roleInstruction: RoleInstructionsSnapshotEntry = {
                roleId: snapshot.roleId!, name: snapshot.roleName, instruction: snapshot.roleSystemPrompt,
                ...(snapshot.roleMetadataVersion !== undefined ? { version: snapshot.roleMetadataVersion } : {}),
                promptHash: snapshot.rolePromptHash,
            };
            return await this.deps.store.resolveRoleDrift(experimentId, decision, { roleInstruction, plannedRuns });
        } finally {
            await this.deps.leaseCoordinator.release(experimentId, this.ownerId, lease.fencingEpoch);
        }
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
        if (['stopping', 'stopped', 'cancelled', 'paused_role_drift', 'budget_exhausted'].includes(experiment.status)) {
            throw new Error(`Role experiment is not executable in status ${experiment.status}.`);
        }
        if (this.activeExperiments.has(experimentId)) {
            throw new Error('This runner already owns an active execution for the experiment.');
        }
        const acquired = await this.deps.leaseCoordinator.acquire(experimentId, this.ownerId);
        if (!acquired.acquired || !acquired.lease) {
            throw new Error('Role experiment is already leased by another worker.');
        }

        this.activeExperiments.add(experimentId);
        const lease = acquired.lease;
        let budgetTracker!: RoleBudgetTracker;
        let budgetExceededReason: string | undefined;
        let leaseLost = false;
        try {
            const recoveryCandidates = await this.listRecoveryCandidates(experimentId);
            if (recoveryCandidates.length) throw new Error('Resolve running claims before starting another worker.');
            budgetTracker = await this.createBudgetTracker(experiment);
            const runs = await this.deps.store.listRuns(experimentId);
            let cursor = 0;
            const worker = async () => {
                while (!signal.aborted && !budgetExceededReason && !leaseLost) {
                    const latestExperiment = await this.deps.store.getExperiment(experimentId);
                    if (
                        !latestExperiment ||
                        ['stopping', 'stopped', 'cancelled', 'paused_role_drift', 'budget_exhausted'].includes(latestExperiment.status)
                    ) return;

                    const index = cursor++;
                    if (index >= runs.length) return;
                    const run = runs[index];
                    if (!run || run.status !== 'planned') continue;

                    const renewed = await this.deps.leaseCoordinator.renew(
                        experimentId, this.ownerId, lease.fencingEpoch,
                    );
                    if (!renewed.acquired || !renewed.lease) {
                        leaseLost = true;
                        return;
                    }
                    try {
                        await this.executeRun(run.runId, signal, {
                            lease: renewed.lease,
                            budgetTracker,
                        });
                    } catch (error) {
                        if (error instanceof RolePromptDriftError) return;
                        if (error instanceof RoleBudgetExceededError) {
                            budgetExceededReason = error.reason;
                            return;
                        }
                        if (error instanceof RoleLeaseLostError) {
                            leaseLost = true;
                            return;
                        }
                        if (signal.aborted) return;
                    }
                    const budgetCheck = budgetTracker.check();
                    if (!budgetCheck.allowed) {
                        budgetExceededReason = budgetCheck.exceededReason ?? 'unknown';
                        return;
                    }
                }
            };

            const workerCount = Math.min(experiment.config.runner.concurrency, runs.length);
            await Promise.all(Array.from({ length: workerCount }, () => worker()));
            if (leaseLost) throw new RoleLeaseLostError(experimentId);

            const finalRuns = await this.deps.store.listRuns(experimentId);
            const succeeded = finalRuns.filter((run) => run.status === 'succeeded').length;
            const failed = finalRuns.filter((run) => run.status === 'failed').length;
            const cancelled = finalRuns.filter((run) => run.status === 'cancelled').length;
            const notStarted = finalRuns.filter((run) => run.status === 'planned').length;
            const stillRunning = finalRuns.some((run) => run.status === 'running');
            const status = budgetExceededReason
                ? 'budget_exhausted'
                : signal.aborted || stillRunning || notStarted > 0 || cancelled > 0
                  ? 'stopped'
                  : failed > 0
                    ? 'completed_with_errors'
                    : 'completed';
            await this.deps.store.updateExperiment(experimentId, {
                budgetUsage: budgetTracker.snapshot(),
                ...(budgetExceededReason ? { budgetExceededReason } : {}),
            });
            await this.deps.store.finalizeExperiment(experimentId, status);
            return { succeeded, failed, cancelled, notStarted };
        } finally {
            try {
                await this.deps.leaseCoordinator.release(experimentId, this.ownerId, lease.fencingEpoch);
            } finally {
                this.activeExperiments.delete(experimentId);
            }
        }
    }

    async executeRun(
        runId: string,
        signal: AbortSignal,
        context?: RunExecutionContext,
    ): Promise<RoleRunRecord> {
        const existing = await this.deps.store.getRun(runId);
        if (!existing) throw new Error(`Role run not found: ${runId}`);
        if (existing.status === 'succeeded') return existing;
        if (existing.status === 'running') throw new Error(`Role run is already running: ${runId}`);
        if (existing.status === 'cancelled') throw new Error(`Cancelled role run cannot be resumed: ${runId}`);
        if (signal.aborted) throw new Error('Role run was aborted before execution.');

        const experiment = await this.deps.store.getExperiment(existing.experimentId);
        if (!experiment) throw new Error(`Role experiment not found: ${existing.experimentId}`);
        if (!context && this.activeExperiments.has(existing.experimentId)) {
            throw new Error('Use the active experiment worker; standalone run execution is blocked while the batch is active.');
        }
        if (['stopping', 'stopped', 'cancelled', 'paused_role_drift', 'budget_exhausted'].includes(experiment.status)) {
            throw new Error(`Role experiment is not executable in status ${experiment.status}.`);
        }

        let lease = context?.lease;
        let ownsLease = false;
        if (!lease) {
            const acquired = await this.deps.leaseCoordinator.acquire(existing.experimentId, this.ownerId);
            if (!acquired.acquired || !acquired.lease) {
                throw new Error('Role experiment is already leased by another worker.');
            }
            lease = acquired.lease;
            ownsLease = true;
        } else if (!(await this.deps.leaseCoordinator.assertValid(existing.experimentId, this.ownerId, lease.fencingEpoch))) {
            throw new RoleLeaseLostError(existing.experimentId);
        }

        const budgetTracker = context?.budgetTracker ?? await this.createBudgetTracker(experiment);
        try {
            return await this.executeRunWithLease(existing, experiment, signal, lease, budgetTracker);
        } finally {
            if (ownsLease) {
                await this.deps.leaseCoordinator.release(existing.experimentId, this.ownerId, lease.fencingEpoch);
            }
        }
    }

    private async executeRunWithLease(
        existing: RoleRunRecord,
        experiment: RoleExperimentRecord,
        signal: AbortSignal,
        lease: WorkerLeaseRecord,
        budgetTracker: RoleBudgetTracker,
    ): Promise<RoleRunRecord> {
        if (existing.roleId !== null) {
            let currentSnapshot: Awaited<ReturnType<RoleSnapshotBuilder['build']>>;
            try {
                currentSnapshot = await this.deps.snapshotBuilder.build(existing.agentId, existing.roleId, {
                    provider: existing.providerId,
                    model: existing.modelId,
                });
            } catch (error) {
                await this.deps.store.pauseForRoleDrift(experiment.experimentId, {
                    roleId: existing.roleId,
                    oldHash: existing.rolePromptHash,
                    newHash: 'unavailable',
                    detectedAtSlot: existing.slotSeq,
                    detectedAt: iso(this.now),
                    reason: error instanceof Error ? error.message : 'Current role snapshot is unavailable.',
                });
                throw new RolePromptDriftError(existing.roleId, existing.slotSeq);
            }
            const drift = detectRolePromptDrift(existing, currentSnapshot);
            const explicitlyKeptFrozenSnapshot = drift && experiment.roleDriftDecisions.some((decision) =>
                decision.action === 'keep_snapshot' && decision.roleId === drift.roleId &&
                decision.oldHash === drift.oldHash && decision.newHash === drift.newHash,
            );
            if (drift && !explicitlyKeptFrozenSnapshot) {
                await this.deps.store.pauseForRoleDrift(experiment.experimentId, {
                    ...drift,
                    detectedAtSlot: existing.slotSeq,
                    detectedAt: iso(this.now),
                });
                throw new RolePromptDriftError(drift.roleId, existing.slotSeq);
            }
        }
        const latestExperiment = await this.deps.store.getExperiment(experiment.experimentId);
        if (!latestExperiment || latestExperiment.status === 'paused_role_drift') {
            throw new Error('Role experiment is paused pending a role-drift decision.');
        }
        const messages = JSON.parse(existing.promptSent) as AdapterMessage[];
        const estimatedInputTokens = estimateTokens(existing.promptSent);
        const estimatedOutputTokens = experiment.config.generation.maxOutputTokens;
        const reservationResult = budgetTracker.reserve(estimatedInputTokens, estimatedOutputTokens);
        if (!reservationResult.allowed || !reservationResult.reservation) {
            const reason = reservationResult.exceededReason ?? 'unknown';
            await this.deps.store.updateExperiment(experiment.experimentId, {
                status: 'budget_exhausted',
                budgetUsage: budgetTracker.snapshot(),
                budgetExceededReason: reason,
            });
            throw new RoleBudgetExceededError(reason);
        }
        const reservation = reservationResult.reservation;
        const startedAt = iso(this.now);
        const claimToken = this.createId();
        const run = await this.deps.store.claimRun(existing.runId, startedAt, claimToken);
        if (!run) {
            budgetTracker.cancel(reservation.id);
            const latest = await this.deps.store.getRun(existing.runId);
            if (latest?.status === 'succeeded') return latest;
            throw new Error(`Role run could not be claimed (status: ${latest?.status ?? 'missing'}): ${existing.runId}`);
        }

        const attemptNo = (await this.deps.store.listAttempts(run.runId)).length + 1;
        const attemptId = this.createId();
        const renewed = await this.deps.leaseCoordinator.renew(
            experiment.experimentId, this.ownerId, lease.fencingEpoch,
        );
        if (!renewed.acquired || !renewed.lease) throw new RoleLeaseLostError(experiment.experimentId);
        lease = renewed.lease;

        let response: Awaited<ReturnType<StochasticRunExecutor['execute']>> | undefined;
        let providerFailed = false;
        let providerError: unknown;
        try {
            response = await this.deps.executor.execute({
                messages,
                provider: run.providerId,
                model: run.modelId,
                estimatedTokens: estimatedInputTokens + estimatedOutputTokens,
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
            providerFailed = true;
            providerError = error;
        }

        if (!(await this.deps.leaseCoordinator.assertValid(
            experiment.experimentId, this.ownerId, lease.fencingEpoch,
        ))) {
            throw new RoleLeaseLostError(experiment.experimentId);
        }

        const usage = response?.usage;
        const actualInputTokens = usage?.promptTokens ?? reservation.inputTokens;
        const actualOutputTokens = usage?.completionTokens ?? reservation.outputTokens;
        const budgetCheck = budgetTracker.settle(reservation.id, actualInputTokens, actualOutputTokens);
        const finishedAt = iso(this.now);
        const leaseProof: RoleRunLeaseProof = {
            experimentId: experiment.experimentId,
            ownerId: this.ownerId,
            fencingEpoch: lease.fencingEpoch,
            nowMs: this.now(),
        };

        if (providerFailed) {
            const errorText = providerError instanceof Error ? providerError.message : String(providerError);
            const status = signal.aborted ? 'cancelled' : 'failed';
            const attempt: RoleRunAttempt = {
                attemptId, claimToken, runId: run.runId, slotSeq: run.slotSeq, attemptNo,
                startedAt, finishedAt, status, errorText,
                estimatedInputTokens, estimatedOutputTokens,
            };
            await this.deps.store.finishRun(run.runId, {
                status,
                finishedAt,
                durationMs: Math.max(0, this.now() - Date.parse(startedAt)),
                errorText,
                retryCount: run.retryCount + 1,
            }, attempt, leaseProof);
            await this.deps.store.updateExperiment(experiment.experimentId, {
                budgetUsage: budgetTracker.snapshot(),
                ...(!budgetCheck.allowed
                    ? { status: 'budget_exhausted', budgetExceededReason: budgetCheck.exceededReason }
                    : {}),
            });
            throw providerError;
        }

        const updated: RoleRunRecord = {
            ...run,
            status: 'succeeded',
            startedAt,
            finishedAt,
            durationMs: Math.max(0, this.now() - Date.parse(startedAt)),
            answer: response!.content,
            usage,
        };
        const attempt: RoleRunAttempt = {
            attemptId, claimToken, runId: run.runId, slotSeq: run.slotSeq, attemptNo,
            startedAt, finishedAt, status: 'succeeded', answer: response!.content,
            usage, estimatedInputTokens, estimatedOutputTokens,
        };
        await this.deps.store.finishRun(run.runId, {
            status: updated.status,
            finishedAt: updated.finishedAt,
            durationMs: updated.durationMs,
            answer: updated.answer,
            usage: updated.usage,
        }, attempt, leaseProof);
        await this.deps.store.updateExperiment(experiment.experimentId, {
            budgetUsage: budgetTracker.snapshot(),
            ...(!budgetCheck.allowed
                ? { status: 'budget_exhausted', budgetExceededReason: budgetCheck.exceededReason }
                : {}),
        });
        return updated;
    }

    private async createBudgetTracker(experiment: RoleExperimentRecord): Promise<RoleBudgetTracker> {
        const runs = await this.deps.store.listRuns(experiment.experimentId);
        let initial: RoleBudgetUsage = {
            runs: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0,
        };
        for (const run of runs) {
            const attempts = await this.deps.store.listAttempts(run.runId);
            if (attempts.length) {
                for (const attempt of attempts) {
                    initial = {
                        runs: initial.runs + 1,
                        inputTokens: initial.inputTokens + (attempt.usage?.promptTokens ?? attempt.estimatedInputTokens ?? 0),
                        outputTokens: initial.outputTokens + (attempt.usage?.completionTokens ?? attempt.estimatedOutputTokens ?? 0),
                        totalTokens: 0,
                        costUsd: initial.costUsd + (attempt.costUsd ?? 0),
                    };
                }
            } else if (run.usage) {
                initial = {
                    runs: initial.runs + 1,
                    inputTokens: initial.inputTokens + (run.usage.promptTokens ?? 0),
                    outputTokens: initial.outputTokens + (run.usage.completionTokens ?? 0),
                    totalTokens: 0,
                    costUsd: initial.costUsd,
                };
            }
        }
        if (initial.runs === 0 && experiment.budgetUsage?.runs) {
            initial = experiment.budgetUsage;
        }
        initial = { ...initial, totalTokens: initial.inputTokens + initial.outputTokens };
        const budget = experiment.config.budget;
        return new RoleBudgetTracker({
            maxRuns: budget.maxRuns ?? experiment.config.totalRuns * 2,
            maxInputTokens: budget.maxInputTokens ?? budget.maxTotalTokens,
            maxOutputTokens: budget.maxOutputTokens ?? budget.maxTotalTokens,
            maxTotalTokens: budget.maxTotalTokens,
        }, initial);
    }
}
