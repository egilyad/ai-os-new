import type { IStochasticAnalysisSourceReader } from '../../contracts/stochastic-analysis-source';
import type {
    AnalysisDatasetItem,
    AnalysisDatasetMeta,
    AnalysisDatasetPort,
    AnalysisDatasetQuery,
} from '../../contracts/stochastic-analysis-dataset-port';
import type { RoleExperimentRecord, RoleRunRecord } from '../../contracts/role-stochastic-search';
import type { StochasticResearchRecord, StochasticRunRecord } from '../../contracts/stochastic-search';
import type { SesPersistedSession } from '../../contracts/ses';
import { stableHash } from '../../utils/hash';
import { getDexieDb } from '../database-service';

const STOCHASTIC_PREFIX = 'stochastic-search:';
const ROLE_EXPERIMENT_PREFIX = 'role-experiment:';
const SES_PREFIX = 'ses-session:';

function toIso(value: number | string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

function digestPrompt(prompt: string): string {
    return 'fnv1a32-' + Math.floor(stableHash(prompt) * 0x1_0000_0000).toString(16).padStart(8, '0');
}

function applyQuery(items: AnalysisDatasetItem[], query?: AnalysisDatasetQuery): AnalysisDatasetItem[] {
    if (!query) return items;
    if (query.limit !== undefined && (!Number.isInteger(query.limit) || query.limit < 0)) {
        throw new Error('Analysis dataset limit must be a non-negative integer.');
    }
    if (query.offset !== undefined && (!Number.isInteger(query.offset) || query.offset < 0)) {
        throw new Error('Analysis dataset offset must be a non-negative integer.');
    }
    if (query.minScore !== undefined && !Number.isFinite(query.minScore)) {
        throw new Error('Analysis dataset minScore must be finite.');
    }

    let result = items;
    if (query.statuses?.length) {
        const statuses = new Set(query.statuses);
        result = result.filter((item) => statuses.has(item.status));
    }
    if (query.minScore !== undefined) {
        result = result.filter((item) => item.score !== undefined && item.score >= query.minScore!);
    }
    const offset = query.offset ?? 0;
    return query.limit === undefined
        ? result.slice(offset)
        : result.slice(offset, offset + query.limit);
}

function mapStochasticRun(run: StochasticRunRecord): AnalysisDatasetItem {
    // Completion means generation finished; it is not an acceptance judgment.
    // Until a persisted judge/evaluation record exists, completed runs remain pending.
    const status: AnalysisDatasetItem['status'] =
        run.status === 'failed' ? 'error' : 'pending';
    return {
        itemId: run.id,
        runId: run.id,
        attemptIndex: run.sequence,
        promptDigest: digestPrompt(run.prompt),
        outputText: run.answer ?? '',
        status,
        ...(run.error ? { rejectionReason: run.error } : {}),
        createdAt: toIso(run.createdAt),
    };
}

function mapRoleRun(run: RoleRunRecord, experiment: RoleExperimentRecord): AnalysisDatasetItem {
    // A successful provider call is not a quality/acceptance decision.
    // Keep it pending until a real persisted evaluation supplies accepted/rejected.
    const status: AnalysisDatasetItem['status'] =
        run.status === 'failed' || run.status === 'cancelled' ? 'error' : 'pending';
    return {
        itemId: run.runId,
        runId: run.runId,
        attemptIndex: run.slotSeq,
        promptDigest: digestPrompt(run.promptSent),
        outputText: run.answer ?? '',
        status,
        tags: ['role:' + run.roleName, 'agent:' + run.agentId],
        ...(run.errorText ? { rejectionReason: run.errorText } :
            run.status === 'cancelled' ? { rejectionReason: 'cancelled' } : {}),
        createdAt: toIso(run.startedAt ?? experiment.createdAt),
    };
}

async function stochasticDatasetMeta(research: StochasticResearchRecord): Promise<AnalysisDatasetMeta> {
    const runs = await getDexieDb().stochasticRuns.where('researchId').equals(research.id).toArray();
    return {
        datasetId: STOCHASTIC_PREFIX + research.id,
        sourceKind: 'stochastic-search',
        title: research.title,
        createdAt: toIso(research.createdAt),
        updatedAt: toIso(research.updatedAt),
        totalItems: runs.length,
        acceptedItems: 0, // No persisted accepted/rejected judge result exists in StochasticRunRecord.
        metadata: {
            provider: research.provider,
            model: research.model,
            question: research.question,
            status: research.status,
        },
    };
}

function sesDatasetMeta(session: SesPersistedSession): AnalysisDatasetMeta {
    return {
        datasetId: SES_PREFIX + session.id,
        sourceKind: 'ses-session',
        title: session.execution.question.slice(0, 120),
        createdAt: toIso(session.createdAt),
        updatedAt: toIso(session.updatedAt),
        totalItems: session.attempts.length,
        acceptedItems: session.accepted.length,
        metadata: {
            provider: session.execution.provider,
            model: session.execution.model,
            status: session.status,
            stopReason: session.stopReason,
        },
    };
}

async function roleDatasetMeta(experiment: RoleExperimentRecord): Promise<AnalysisDatasetMeta> {
    const runs = await getDexieDb().roleRuns.where('experimentId').equals(experiment.experimentId).toArray();
    const latestRunTime = runs.reduce((latest, run) => {
        const candidate = run.finishedAt ?? run.startedAt;
        return candidate && Date.parse(candidate) > Date.parse(latest) ? candidate : latest;
    }, experiment.createdAt);
    return {
        datasetId: ROLE_EXPERIMENT_PREFIX + experiment.experimentId,
        sourceKind: 'role-experiment',
        title: experiment.config.query.slice(0, 120),
        createdAt: toIso(experiment.createdAt),
        updatedAt: toIso(latestRunTime),
        totalItems: runs.length,
        acceptedItems: 0, // Provider success is not a persisted acceptance judgment.
        metadata: {
            provider: experiment.config.providerId,
            model: experiment.config.modelId,
            agentId: experiment.config.agentId,
            status: experiment.status,
            scheduleMode: experiment.config.scheduleMode,
        },
    };
}

/**
 * Dexie adapter for both the legacy stochastic-search analysis source and the
 * generic read-only AnalysisDatasetPort. Existing getSource callers remain
 * source-compatible; the dataset port never writes synthetic SS records.
 */
export class DexieStochasticAnalysisSourceReader
    implements IStochasticAnalysisSourceReader, AnalysisDatasetPort
{
    async getSource(id: string) {
        const research = await getDexieDb().stochasticResearches.get(id);
        if (!research) return undefined;
        return {
            id: research.id,
            provider: research.provider,
            model: research.model,
        };
    }

    async listDatasets(sourceKind?: AnalysisDatasetMeta['sourceKind']): Promise<readonly AnalysisDatasetMeta[]> {
        const db = getDexieDb();
        const datasets: AnalysisDatasetMeta[] = [];
        if (!sourceKind || sourceKind === 'stochastic-search') {
            const researches = await db.stochasticResearches.toArray();
            datasets.push(...await Promise.all(researches.map(stochasticDatasetMeta)));
        }
        if (!sourceKind || sourceKind === 'role-experiment') {
            const experiments = await db.roleExperiments.toArray();
            datasets.push(...await Promise.all(experiments.map(roleDatasetMeta)));
        }
        if (!sourceKind || sourceKind === 'ses-session') {
            const rows = await db.keyValue.where('id').startsWith(SES_PREFIX).toArray();
            const sessions = rows
                .map((row) => row.value as SesPersistedSession | undefined)
                .filter((session): session is SesPersistedSession => Boolean(session && typeof session.id === 'string'));
            datasets.push(...sessions.map(sesDatasetMeta));
        }
        return datasets.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }

    async getDatasetMeta(datasetId: string): Promise<AnalysisDatasetMeta | null> {
        const db = getDexieDb();
        if (datasetId.startsWith(STOCHASTIC_PREFIX)) {
            const id = datasetId.slice(STOCHASTIC_PREFIX.length);
            const research = await db.stochasticResearches.get(id);
            return research ? stochasticDatasetMeta(research) : null;
        }
        if (datasetId.startsWith(ROLE_EXPERIMENT_PREFIX)) {
            const id = datasetId.slice(ROLE_EXPERIMENT_PREFIX.length);
            const experiment = await db.roleExperiments.get(id);
            return experiment ? roleDatasetMeta(experiment) : null;
        }
        if (datasetId.startsWith(SES_PREFIX)) {
            const row = await db.keyValue.get(datasetId);
            const session = row?.value as SesPersistedSession | undefined;
            return session ? sesDatasetMeta(session) : null;
        }
        return null;
    }

    async readItems(datasetId: string, query?: AnalysisDatasetQuery): Promise<readonly AnalysisDatasetItem[]> {
        const db = getDexieDb();
        let items: AnalysisDatasetItem[];
        if (datasetId.startsWith(STOCHASTIC_PREFIX)) {
            const id = datasetId.slice(STOCHASTIC_PREFIX.length);
            const runs = await db.stochasticRuns.where('researchId').equals(id).sortBy('sequence');
            items = runs.map(mapStochasticRun);
        } else if (datasetId.startsWith(ROLE_EXPERIMENT_PREFIX)) {
            const id = datasetId.slice(ROLE_EXPERIMENT_PREFIX.length);
            const experiment = await db.roleExperiments.get(id);
            if (!experiment) throw new Error('Analysis dataset not found: ' + datasetId);
            const runs = await db.roleRuns.where('experimentId').equals(id).sortBy('slotSeq');
            items = runs.map((run) => mapRoleRun(run, experiment));
        } else if (datasetId.startsWith(SES_PREFIX)) {
            const row = await db.keyValue.get(datasetId);
            const session = row?.value as SesPersistedSession | undefined;
            if (!session) throw new Error('Analysis dataset not found: ' + datasetId);
            items = session.attempts.map((attempt) => {
                const isError = attempt.rejectionReason?.startsWith('executor_error:') ||
                    attempt.rejectionReason?.startsWith('invalid_candidate:') ||
                    attempt.rejectionReason?.startsWith('aborted_before');
                const status: AnalysisDatasetItem['status'] = attempt.accepted
                    ? 'accepted' : isError ? 'error' : 'rejected';
                return {
                    itemId: session.id + ':' + attempt.step + ':' + attempt.attempt,
                    runId: session.id,
                    attemptIndex: attempt.attempt,
                    promptDigest: digestPrompt(session.execution.question + ':' + attempt.step + ':' + attempt.attempt),
                    outputText: attempt.candidateContent,
                    status,
                    score: attempt.score,
                    ...(attempt.rejectionReason ? { rejectionReason: attempt.rejectionReason } : {}),
                    createdAt: toIso(attempt.attemptedAt ?? session.updatedAt),
                };
            });
        } else {
            throw new Error('Unsupported analysis dataset: ' + datasetId);
        }
        return applyQuery(items, query);
    }
}
