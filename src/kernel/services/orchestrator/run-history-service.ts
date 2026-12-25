import type {
    IRunHistoryService,
    RunHistoryFailure,
    RunHistoryRecord,
} from '../../contracts/run-history';
import { rootLogger } from '../logger-service';

const LOGGER = rootLogger.child('RunHistoryService');
const PREFIX = 'run-history:';
const INDEX_KEY = 'run-history:index';
const MAX_RUNS = 200;
const MAX_STEPS = 200;
const MAX_ARTIFACTS = 200;
const MAX_CONTENT = 2000;

interface RunHistoryDeps {
    database: {
        getKv<T>(id: string): Promise<T | null>;
        setKv<T>(id: string, value: T): Promise<void>;
        deleteKv?(id: string): Promise<void>;
    };
}

export class RunHistoryService implements IRunHistoryService {
    // Serialize index updates so concurrent saves cannot overwrite each other's IDs.
    private saveQueue: Promise<void> = Promise.resolve();

    constructor(private deps: RunHistoryDeps) {}

    async save(record: RunHistoryRecord): Promise<void> {
        // The index shares the same KV namespace as run records.
        if (!record.runId || record.runId === 'index') {
            LOGGER.error('RunHistoryService', 'Invalid run ID', { runId: record.runId });
            return;
        }
        const stored: RunHistoryRecord = {
            ...record,
            steps: record.steps.slice(-MAX_STEPS),
            artifacts: record.artifacts.slice(-MAX_ARTIFACTS).map((a) => ({
                ...a,
                content: a.content.slice(0, MAX_CONTENT),
            })),
        };
        const persist = async (): Promise<void> => {
            try {
                const index = (await this.deps.database.getKv<string[]>(INDEX_KEY)) ?? [];
                const previous = !index.includes(stored.runId)
                    ? await this.deps.database.getKv<RunHistoryRecord>(`${PREFIX}${stored.runId}`)
                    : null;
                await this.deps.database.setKv(`${PREFIX}${stored.runId}`, stored);
                if (!index.includes(stored.runId)) {
                    const updated = [...index, stored.runId];
                    const retained = updated.slice(-MAX_RUNS);
                    try {
                        await this.deps.database.setKv(INDEX_KEY, retained);
                    } catch (e) {
                        // Do not leave a newly written record orphaned if indexing fails.
                        if (previous || this.deps.database.deleteKv) {
                            try {
                                if (previous) {
                                    await this.deps.database.setKv(`${PREFIX}${stored.runId}`, previous);
                                } else {
                                    await this.deps.database.deleteKv!(`${PREFIX}${stored.runId}`);
                                }
                            } catch (cleanupError) {
                                LOGGER.error('RunHistoryService', 'Failed to roll back unindexed run', { runId: stored.runId, error: cleanupError });
                            }
                        }
                        throw e;
                    }
                    // Only remove records after the new index is durable.
                    // A cleanup failure must not turn a successful save into a failure.
                    if (this.deps.database.deleteKv) {
                        for (const id of new Set(updated.slice(0, -MAX_RUNS))) {
                            if (retained.includes(id) || id === 'index') continue;
                            try {
                                await this.deps.database.deleteKv(`${PREFIX}${id}`);
                            } catch (e) {
                                LOGGER.error('RunHistoryService', 'Failed to prune run', { runId: id, error: e });
                            }
                        }
                    }
                }
            } catch (e) {
                LOGGER.error('RunHistoryService', 'Failed to persist run', {
                    runId: record.runId,
                    error: e,
                });
            }
        };
        const pending = this.saveQueue.then(persist);
        this.saveQueue = pending.catch(() => {});
        await pending;
    }

    async get(runId: string): Promise<RunHistoryRecord | null> {
        if (!runId || runId === 'index') return null;
        try {
            return await this.deps.database.getKv<RunHistoryRecord>(`${PREFIX}${runId}`);
        } catch (e) {
            LOGGER.error('RunHistoryService', 'Failed to read run', { runId, error: e });
            return null;
        }
    }

    async list(): Promise<RunHistoryRecord[]> {
        try {
            const index = (await this.deps.database.getKv<string[]>(INDEX_KEY)) ?? [];
            const records = await Promise.all(index.map((id) => this.get(id)));
            return records
                .filter((r): r is RunHistoryRecord => r !== null)
                .sort((a, b) => b.finishedAt - a.finishedAt);
        } catch (e) {
            LOGGER.error('RunHistoryService', 'Failed to list runs', { error: e });
            return [];
        }
    }

    async listFailures(query?: string): Promise<RunHistoryFailure[]> {
        const needle = query?.trim().toLowerCase() ?? '';
        const records = await this.list();
        const failures: RunHistoryFailure[] = [];
        for (const record of records) {
            for (const step of record.steps) {
                const error = step.output['error'];
                if (typeof error !== 'string' || error.length === 0) continue;
                if (needle && !error.toLowerCase().includes(needle)) continue;
                failures.push({
                    runId: record.runId,
                    nodeId: step.nodeId,
                    error: error.slice(0, MAX_CONTENT),
                    timestamp: step.timestamp,
                });
            }
        }
        return failures.sort((a, b) => b.timestamp - a.timestamp);
    }
}
