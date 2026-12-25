import type {
  AnalysisDatasetItem, AnalysisDatasetMeta, AnalysisDatasetPort, AnalysisDatasetQuery,
} from '../../contracts/stochastic-analysis-dataset-port';

export interface RoleExperimentSummaryLike {
  readonly id: string; readonly title: string; readonly createdAt: string; readonly updatedAt: string;
  readonly totalRuns: number; readonly acceptedRuns: number; readonly roleVersionId?: string;
}
export interface RoleRunRecordLike {
  readonly id: string; readonly experimentId: string; readonly attemptIndex: number;
  readonly promptDigest: string; readonly outputText: string; readonly status: AnalysisDatasetItem['status'];
  readonly score?: number; readonly createdAt: string;
}
export interface RoleExperimentReadSource {
  listExperiments(): Promise<readonly RoleExperimentSummaryLike[]>;
  getExperiment(experimentId: string): Promise<RoleExperimentSummaryLike | null>;
  listRuns(experimentId: string): Promise<readonly RoleRunRecordLike[]>;
}
export class RoleExperimentAnalysisReader implements AnalysisDatasetPort {
  constructor(private readonly source: RoleExperimentReadSource) {}
  async listDatasets(sourceKind?: AnalysisDatasetMeta['sourceKind']): Promise<readonly AnalysisDatasetMeta[]> {
    if (sourceKind && sourceKind !== 'role-experiment') return [];
    return (await this.source.listExperiments()).map((exp) => ({
      datasetId: exp.id, sourceKind: 'role-experiment', title: exp.title,
      createdAt: exp.createdAt, updatedAt: exp.updatedAt, totalItems: exp.totalRuns,
      acceptedItems: exp.acceptedRuns,
      ...(exp.roleVersionId ? { metadata: { roleVersionId: exp.roleVersionId } } : {}),
    }));
  }
  async getDatasetMeta(datasetId: string): Promise<AnalysisDatasetMeta | null> {
    const exp = await this.source.getExperiment(datasetId);
    if (!exp) return null;
    return {
      datasetId: exp.id, sourceKind: 'role-experiment', title: exp.title,
      createdAt: exp.createdAt, updatedAt: exp.updatedAt, totalItems: exp.totalRuns,
      acceptedItems: exp.acceptedRuns,
      ...(exp.roleVersionId ? { metadata: { roleVersionId: exp.roleVersionId } } : {}),
    };
  }
  async readItems(datasetId: string, query?: AnalysisDatasetQuery): Promise<readonly AnalysisDatasetItem[]> {
    const runs = await this.source.listRuns(datasetId);
    const filtered = runs.filter((run) =>
      (!query?.statuses || query.statuses.includes(run.status)) &&
      (query?.minScore === undefined || (run.score ?? -Infinity) >= query.minScore));
    const offset = Math.max(0, query?.offset ?? 0);
    const limit = Math.max(0, query?.limit ?? filtered.length);
    return filtered.slice(offset, offset + limit).map((run) => ({
      itemId: run.id, runId: run.id, attemptIndex: run.attemptIndex,
      promptDigest: run.promptDigest, outputText: run.outputText, status: run.status,
      ...(run.score !== undefined ? { score: run.score } : {}), createdAt: run.createdAt,
    }));
  }
}
