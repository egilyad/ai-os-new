export interface AnalysisDatasetMeta {
  readonly datasetId: string;
  readonly sourceKind: 'stochastic-search' | 'role-experiment' | 'ses-session' | 'custom';
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly totalItems: number;
  readonly acceptedItems: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AnalysisDatasetItem {
  readonly itemId: string;
  readonly runId: string;
  readonly attemptIndex: number;
  readonly promptDigest: string;
  readonly outputText: string;
  readonly status: 'accepted' | 'rejected' | 'error' | 'pending';
  readonly score?: number;
  readonly tags?: readonly string[];
  readonly rejectionReason?: string;
  readonly createdAt: string;
}

export interface AnalysisDatasetQuery {
  readonly statuses?: readonly AnalysisDatasetItem['status'][];
  readonly limit?: number;
  readonly offset?: number;
  readonly minScore?: number;
}

export interface AnalysisDatasetPort {
  listDatasets(sourceKind?: AnalysisDatasetMeta['sourceKind']): Promise<readonly AnalysisDatasetMeta[]>;
  getDatasetMeta(datasetId: string): Promise<AnalysisDatasetMeta | null>;
  readItems(datasetId: string, query?: AnalysisDatasetQuery): Promise<readonly AnalysisDatasetItem[]>;
}
