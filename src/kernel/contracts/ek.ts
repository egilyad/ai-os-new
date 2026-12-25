export type EnrichmentCategory = 'primary_evidence' | 'counter_evidence' | 'methodological' | 'quantitative' | 'contextual';
export interface SourceTrustDossier {
  readonly sourceId: string; readonly domain: string; readonly trustScore: number;
  readonly isPrimarySource: boolean; readonly verifiedAt: string; readonly notes?: string;
}
export interface ProvenanceChain {
  readonly corpusId: string; readonly gapId: string; readonly query: string;
  readonly materialId: string; readonly findingId?: string;
}
export interface EnrichmentMaterial {
  readonly materialId: string; readonly url: string; readonly title: string; readonly excerpt: string;
  readonly domain: string; readonly category: EnrichmentCategory; readonly clusterId?: string;
  readonly trustScore: number; readonly trustDossier?: SourceTrustDossier; readonly provenance: ProvenanceChain; readonly fetchedAt: string;
}
export interface EkSourceFetchPort {
  search(query: string, signal?: AbortSignal): Promise<readonly { url: string; title: string; snippet: string }[]>;
  fetch(url: string, signal?: AbortSignal): Promise<{ url: string; title: string; text: string }>;
}
export interface EkApprovalPort {
  approveQuery(input: { gapId: string; query: string; category: EnrichmentCategory }): Promise<boolean>;
}
export interface EkTrustPort {
  getDossier(input: { url: string; title: string }): Promise<SourceTrustDossier | null>;
}
