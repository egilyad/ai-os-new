import type { IRoleExperimentStore } from '../../contracts/role-experiment-store';
import type {
    RoleExperimentRecord,
    RoleRunRecord,
    RoleRunAttempt,
} from '../../contracts/role-stochastic-search';
import { getDexieDb } from '../database-service';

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
        changes: Partial<Pick<RoleExperimentRecord, 'status' | 'roleDriftDecisions' | 'analysisVersion'>>,
    ): Promise<void> {
        const table = getDexieDb().roleExperiments;
        if (!(await table.get(experimentId))) {
            throw new Error(`Role experiment not found: ${experimentId}`);
        }
        await table.update(experimentId, changes);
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
