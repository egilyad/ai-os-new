import { getDexieDb } from '../database-service';
import type {
    StochasticResearchRecord,
    StochasticRunRecord,
    IStochasticSearchStorage,
} from '../../contracts/stochastic-search';

/** Dexie-backed storage for stochastic research and immutable run answers. */
export class StochasticSearchStorage implements IStochasticSearchStorage {
    async listResearches(): Promise<StochasticResearchRecord[]> {
        return getDexieDb().stochasticResearches.orderBy('updatedAt').reverse().toArray();
    }

    async getResearch(id: string): Promise<StochasticResearchRecord | undefined> {
        return getDexieDb().stochasticResearches.get(id);
    }

    async getRuns(researchId: string): Promise<StochasticRunRecord[]> {
        return getDexieDb()
            .stochasticRuns.where('researchId')
            .equals(researchId)
            .sortBy('sequence');
    }

    async createResearch(
        research: StochasticResearchRecord,
        runs: StochasticRunRecord[],
    ): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.stochasticResearches, db.stochasticRuns, async () => {
            await db.stochasticResearches.add(research);
            await db.stochasticRuns.bulkAdd(runs);
        });
    }

    async updateResearch(
        id: string,
        changes: Partial<Pick<StochasticResearchRecord, 'status' | 'updatedAt'>>,
    ): Promise<void> {
        await getDexieDb().stochasticResearches.update(id, changes);
    }

    /** Only state and run metadata may change; a saved answer is never replaced. */
    async updateRun(
        id: string,
        changes: Partial<
            Pick<
                StochasticRunRecord,
                | 'status'
                | 'error'
                | 'attemptCount'
                | 'startedAt'
                | 'completedAt'
                | 'latencyMs'
                | 'tokens'
                | 'promptTokens'
                | 'completionTokens'
                | 'systemFingerprint'
                | 'finishReason'
                | 'answer'
                | 'extractionStatus'
                | 'extractionError'
                | 'answerHash'
            >
        >,
    ): Promise<void> {
        const table = getDexieDb().stochasticRuns;
        const current = await table.get(id);
        if (!current) throw new Error(`Stochastic run not found: ${id}`);
        if (
            Object.prototype.hasOwnProperty.call(changes, 'answer') &&
            current.answer !== undefined &&
            changes.answer !== current.answer
        )
            throw new Error(`Stochastic run answer is immutable: ${id}`);
        if (
            Object.prototype.hasOwnProperty.call(changes, 'answerHash') &&
            current.answerHash !== undefined &&
            changes.answerHash !== current.answerHash
        )
            throw new Error(`Stochastic run answer hash is immutable: ${id}`);
        await table.update(id, changes);
    }
}
