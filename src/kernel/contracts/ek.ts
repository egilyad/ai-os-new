export type EnrichmentCategory =
  | 'primary_evidence'
  | 'counter_evidence'
  | 'methodological'
  | 'quantitative'
  | 'contextual';

export type SourceTrustAssessmentStatus = 'assessed' | 'unassessed';

export interface SourceTrustDossier {
  readonly sourceId: string;
  readonly domain: string;
  /** Policy-derived score. Unassessed sources use 0 and carry an explicit status. */
  readonly trustScore: number;
  readonly isPrimarySource: boolean;
  readonly assessmentStatus: SourceTrustAssessmentStatus;
  readonly verifiedAt: string;
  readonly notes?: string;
}

export interface ProvenanceChain {
  readonly corpusId: string;
  readonly corpusSnapshotId: string;
  readonly analysisId: string;
  readonly gapId: string;
  readonly query: string;
  readonly materialId: string;
  readonly findingId?: string;
}

export interface EnrichmentMaterial {
  readonly materialId: string;
  readonly sourceId: string;
  readonly url: string;
  readonly title: string;
  readonly excerpt: string;
  readonly domain: string;
  readonly category: EnrichmentCategory;
  readonly clusterId?: string;
  readonly trustScore: number;
  readonly trustDossier: SourceTrustDossier;
  readonly provenance: ProvenanceChain;
  readonly fetchedAt: string;
}

export interface EkSearchHit {
  readonly sourceId: string;
  readonly url: string;
  readonly title: string;
  readonly snippet: string;
}

export interface EkFetchedSource {
  readonly url: string;
  readonly title: string;
  readonly text: string;
}

export interface EkSourceFetchPort {
  search(query: string, signal?: AbortSignal): Promise<readonly EkSearchHit[]>;
  fetch(url: string, signal?: AbortSignal): Promise<EkFetchedSource>;
}

export interface EkApprovalPort {
  approveQuery(input: {
    analysisId: string;
    corpusId: string;
    gapId: string;
    query: string;
    category: EnrichmentCategory;
  }): Promise<boolean>;
}

export interface EkTrustPolicyPort {
  assess(input: { sourceId: string; domain: string; url: string }): SourceTrustDossier;
}

export interface EkMaterialStore {
  appendMany(materials: readonly EnrichmentMaterial[]): Promise<void>;
  get(materialId: string): Promise<EnrichmentMaterial | null>;
  listByGap(analysisId: string, gapId: string): Promise<EnrichmentMaterial[]>;
}
