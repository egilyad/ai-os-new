import type { IRoleExperimentStore, RoleRunLeaseProof } from '../../contracts/role-experiment-store';
import type {
    RoleExperimentRecord,
    RoleRunRecord,
    RoleRunAttempt,
    RoleDriftDetection,
    RoleDriftDecision,
    RoleDriftResolutionPlan,
} from '../../contracts/role-stochastic-search';
import { getDexieDb } from '../database-service';

const leaseKey = (experimentId: string) => `role-stochastic-search:lease:${experimentId}`;

/**
 * Isolated persistence for Role Stochastic Search.
 * Role runs never masquerade as Stochastic Search research/run records.
 */
export class DexieRoleExperimentStore implements IRoleExperimentStore {
    async createExperiment(record: RoleExperimentRecord): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.roleExperiments, async () => {
            await db.roleExperiments.add(record);
        });
    }

    async createExperimentPlan(record: RoleExperimentRecord, runs: RoleRunRecord[]): Promise<void> {
        if (runs.some((run) => run.experimentId !== record.experimentId)) {
            throw new Error('Every planned run must belong to the created experiment.');
        }
        const db = getDexieDb();
        await db.transaction('rw', db.roleExperiments, db.roleRuns, async () => {
            await db.roleExperiments.add(record);
            if (runs.length > 0) await db.roleRuns.bulkAdd(runs);
        });
    }

    getExperiment(experimentId: string): Promise<RoleExperimentRecord | undefined> {
        return getDexieDb().roleExperiments.get(experimentId);
    }

    async listExperiments(): Promise<RoleExperimentRecord[]> {
        return getDexieDb().roleExperiments.orderBy('createdAt').reverse().toArray();
    }

    async updateExperiment(
        experimentId: string,
        changes: Partial<Pick<RoleExperimentRecord, 'status' | 'roleDriftDecisions' | 'analysisVersion' | 'budgetUsage' | 'budgetExceededReason'>>,
    ): Promise<void> {
        const table = getDexieDb().roleExperiments;
        if (!(await table.get(experimentId))) {
            throw new Error(`Role experiment not found: ${experimentId}`);
        }
        await table.update(experimentId, changes);
    }

    /** Atomically pause scheduling and preserve the detected role drift. */
    async pauseForRoleDrift(experimentId: string, detection: RoleDriftDetection): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, async () => {
            const current = await db.roleExperiments.get(experimentId);
            if (!current || !['created', 'running'].includes(current.status)) return false;
            if (current.pendingRoleDrift) return true;
            await db.roleExperiments.update(experimentId, {
                status: 'paused_role_drift',
                pendingRoleDrift: detection,
            });
            return true;
        });
    }

    /** Apply an explicit drift decision atomically; no running slot may remain. */
    async resolveRoleDrift(experimentId: string, decision: RoleDriftDecision, plan?: RoleDriftResolutionPlan): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, db.roleRuns, async () => {
            const current = await db.roleExperiments.get(experimentId);
            const pending = current?.pendingRoleDrift;
            if (!current || current.status !== 'paused_role_drift' || !pending ||
                pending.roleId !== decision.roleId || pending.oldHash !== decision.oldHash ||
                pending.newHash !== decision.newHash || pending.detectedAtSlot !== decision.detectedAtSlot) return false;
            const runs = await db.roleRuns.where('experimentId').equals(experimentId).toArray();
            if (runs.some((run) => run.status === 'running')) return false;
            if (decision.action === 'switch_to_new') {
                if (!plan?.roleInstruction || !plan.plannedRuns) throw new Error('Switching requires a replacement snapshot and planned runs.');
                const planned = runs.filter((run) => run.roleId === decision.roleId && run.status === 'planned');
                const replacements = new Map(plan.plannedRuns.map((run) => [run.runId, run]));
                if (planned.length !== replacements.size || planned.some((run) => !replacements.has(run.runId))) {
                    throw new Error('Replacement plan must cover every remaining planned slot for the changed role.');
                }
                for (const run of planned) {
                    const replacement = replacements.get(run.runId)!;
                    if (replacement.roleId !== run.roleId || replacement.experimentId !== experimentId ||
                        replacement.slotSeq !== run.slotSeq || !replacement.promptSent) {
                        throw new Error('Replacement run does not match its frozen slot identity.');
                    }
                    await db.roleRuns.update(run.runId, {
                        roleName: replacement.roleName, roleVersion: replacement.roleVersion,
                        rolePromptHash: replacement.rolePromptHash, promptSent: replacement.promptSent,
                    });
                }
                const roleInstructions = current.roleInstructions.filter((entry) => entry.roleId !== decision.roleId);
                roleInstructions.push(plan.roleInstruction);
                await db.roleExperiments.update(experimentId, {
                    roleInstructions, roleDriftDecisions: [...current.roleDriftDecisions, decision],
                    pendingRoleDrift: undefined, status: 'created',
                });
                return true;
            }
            await db.roleExperiments.update(experimentId, {
                roleDriftDecisions: [...current.roleDriftDecisions, decision],
                pendingRoleDrift: undefined,
                status: decision.action === 'stop_experiment' ? 'stopped' : 'created',
            });
            return true;
        });
    }

    /** Persist stop intent before signalling local workers. */
    async requestStop(experimentId: string): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, async () => {
            const current = await db.roleExperiments.get(experimentId);
            if (!current || !['created', 'running'].includes(current.status)) return false;
            await db.roleExperiments.update(experimentId, { status: current.status === 'created' ? 'stopped' : 'stopping' });
            return true;
        });
    }

    /** A stop request wins over a concurrent normal completion. */
    async finalizeExperiment(experimentId: string, status: 'stopped' | 'completed' | 'completed_with_errors' | 'budget_exhausted'): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.roleExperiments, db.roleRuns, async () => {
            const current = await db.roleExperiments.get(experimentId);
            if (!current || !['created', 'running', 'stopping'].includes(current.status)) return;
            const runs = await db.roleRuns.where('experimentId').equals(experimentId).toArray();
            if (runs.some((run) => run.status === 'running')) return;
            await db.roleExperiments.update(experimentId, {
                status: current.status === 'stopping' ? 'stopped' : status,
            });
        });
    }

    /** Explicit resume gate; does not change any run or invoke a provider. */
    async resumeStoppedExperiment(experimentId: string): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, db.roleRuns, async () => {
            const current = await db.roleExperiments.get(experimentId);
            if (!current || current.status !== 'stopped') return false;
            const runs = await db.roleRuns.where('experimentId').equals(experimentId).toArray();
            if (runs.some((run) => run.status === 'running')) return false;
            await db.roleExperiments.update(experimentId, { status: 'created' });
            return true;
        });
    }

    async createRuns(records: RoleRunRecord[]): Promise<void> {
        if (records.length === 0) return;
        const experimentIds = new Set(records.map((record) => record.experimentId));
        if (experimentIds.size !== 1) {
            throw new Error('A Role Search run batch must belong to exactly one experiment.');
        }
        const db = getDexieDb();
        await db.transaction('rw', db.roleRuns, async () => {
            await db.roleRuns.bulkAdd(records);
        });
    }

    getRun(runId: string): Promise<RoleRunRecord | undefined> {
        return getDexieDb().roleRuns.get(runId);
    }

    /**
     * Atomic compare-and-set: only one worker can move a planned/failed slot
     * into running. A concurrent worker receives undefined and must not call LLM.
     */
    async claimRun(runId: string, startedAt: string, claimToken: string): Promise<RoleRunRecord | undefined> {
        if (typeof claimToken !== 'string' || claimToken.trim().length === 0) {
            throw new Error('Role run claim token is required.');
        }
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, db.roleRuns, async () => {
            const current = await db.roleRuns.get(runId);
            const experiment = current && await db.roleExperiments.get(current.experimentId);
            if (!experiment || !['created', 'running', 'completed_with_errors', 'completed'].includes(experiment.status)) return undefined;
            if (!current || (current.status !== 'planned' && current.status !== 'failed')) {
                return undefined;
            }
            if (experiment.status === 'created') await db.roleExperiments.update(current.experimentId, { status: 'running' });
            await db.roleRuns.update(runId, {
                status: 'running',
                claimToken,
                startedAt,
                finishedAt: undefined,
                durationMs: undefined,
                errorText: undefined,
            });
            return {
                ...current,
                status: 'running',
                claimToken,
                startedAt,
                finishedAt: undefined,
                durationMs: undefined,
                errorText: undefined,
            };
        });
    }

    async listRuns(experimentId: string): Promise<RoleRunRecord[]> {
        return getDexieDb().roleRuns
            .where('experimentId')
            .equals(experimentId)
            .sortBy('slotSeq');
    }

    async updateRun(runId: string, changes: Partial<RoleRunRecord>): Promise<void> {
        const table = getDexieDb().roleRuns;
        const current = await table.get(runId);
        if (!current) throw new Error(`Role run not found: ${runId}`);

        for (const immutableField of ['experimentId', 'slotSeq', 'roleId', 'query', 'promptSent'] as const) {
            if (
                Object.prototype.hasOwnProperty.call(changes, immutableField) &&
                changes[immutableField] !== current[immutableField]
            ) {
                throw new Error(`Role run field is immutable: ${immutableField}`);
            }
        }
        if (
            Object.prototype.hasOwnProperty.call(changes, 'answer') &&
            current.answer !== undefined &&
            changes.answer !== current.answer
        ) {
            throw new Error(`Role run answer is immutable: ${runId}`);
        }
        await table.update(runId, changes);
    }

    /** Commit the terminal result and its attempt together, or neither. */
    async finishRun(runId: string, changes: Partial<RoleRunRecord>, attempt: RoleRunAttempt, leaseProof: RoleRunLeaseProof): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.roleExperiments, db.roleRuns, db.roleRunAttempts, db.keyValue, async () => {
            const current = await db.roleRuns.get(runId);
            if (!current || current.status !== 'running') throw new Error(`Role run is not running: ${runId}`);
            const leaseRow = await db.keyValue.get(leaseKey(leaseProof.experimentId));
            const lease = leaseRow?.value as {
                experimentId: string; ownerId: string; fencingEpoch: number; expiresAtMs: number;
            } | undefined;
            if (!lease || lease.experimentId !== current.experimentId ||
                lease.ownerId !== leaseProof.ownerId ||
                lease.fencingEpoch !== leaseProof.fencingEpoch ||
                lease.expiresAtMs <= leaseProof.nowMs) {
                throw new Error('Role experiment lease lost; stale worker cannot commit a result.');
            }
            if (
                typeof current.claimToken !== 'string' ||
                current.claimToken.length === 0 ||
                typeof attempt.claimToken !== 'string' ||
                attempt.claimToken.length === 0 ||
                current.claimToken !== attempt.claimToken
            ) {
                throw new Error('Role run claim no longer owned.');
            }
            if (attempt.runId !== runId || attempt.slotSeq !== current.slotSeq ||
                !['succeeded', 'failed', 'cancelled'].includes(attempt.status) ||
                changes.status !== attempt.status) throw new Error('Invalid role run completion.');
            const allowed = new Set(['status', 'finishedAt', 'durationMs', 'answer', 'usage', 'errorText', 'retryCount']);
            if (Object.keys(changes).some((key) => !allowed.has(key))) throw new Error('Invalid completion fields.');
            await db.roleRunAttempts.add(attempt);
            await db.roleRuns.update(runId, changes);
            await this.settleStop(current.experimentId);
        });
    }

    /** Called inside a transaction covering experiments and runs. */
    private async settleStop(experimentId: string): Promise<void> {
        const db = getDexieDb();
        const experiment = await db.roleExperiments.get(experimentId);
        if (experiment?.status !== 'stopping') return;
        const runs = await db.roleRuns.where('experimentId').equals(experimentId).toArray();
        if (!runs.some((run) => run.status === 'running')) {
            await db.roleExperiments.update(experimentId, { status: 'stopped' });
        }
    }

    /** Explicit recovery only: caller must establish that the worker is abandoned.
     * No provider call is made. A late completion is rejected by the claim check.
     */
    async recoverAbandonedRun(runId: string, expectedClaimToken: string | undefined, recoveredAt: string, attemptId: string): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.roleExperiments, db.roleRuns, db.roleRunAttempts, async () => {
            const run = await db.roleRuns.get(runId);
            if (!run || run.status !== 'running' || run.claimToken !== expectedClaimToken) return false;
            const attempts = await db.roleRunAttempts.where('runId').equals(runId).toArray();
            const attemptNo = Math.max(0, ...attempts.map((a) => a.attemptNo)) + 1;
            const startedAt = run.startedAt ?? recoveredAt;
            const errorText = 'Execution interrupted; explicitly recovered. Provider outcome unknown.';
            await db.roleRunAttempts.add({
                attemptId, runId, slotSeq: run.slotSeq, attemptNo, startedAt, finishedAt: recoveredAt,
                claimToken: expectedClaimToken, status: 'failed', errorText,
                estimatedInputTokens: Math.max(1, Math.ceil(run.promptSent.length / 3)),
                estimatedOutputTokens: typeof run.generationParams.maxOutputTokens === 'number'
                    ? run.generationParams.maxOutputTokens : 0,
            });
            await db.roleRuns.update(runId, {
                status: 'failed', finishedAt: recoveredAt, errorText,
                durationMs: Math.max(0, Date.parse(recoveredAt) - Date.parse(startedAt)),
                retryCount: run.retryCount + 1, claimToken: undefined,
            });
            await this.settleStop(run.experimentId);
            return true;
        });
    }

    async createAttempt(record: RoleRunAttempt): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.roleRunAttempts, async () => {
            await db.roleRunAttempts.add(record);
        });
    }

    async listAttempts(runId: string): Promise<RoleRunAttempt[]> {
        return getDexieDb().roleRunAttempts
            .where('runId')
            .equals(runId)
            .sortBy('attemptNo');
    }
}
