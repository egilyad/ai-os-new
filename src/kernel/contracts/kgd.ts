export interface CorpusRef {
  readonly corpusId: string; readonly snapshotId: string; readonly sourceIds: readonly string[];
  readonly documentCount: number; readonly createdAt: string;
}
export interface ExtractedClaim {
  readonly claimId: string; readonly topicId: string; readonly dimension: string; readonly text: string;
  readonly sourceId: string; readonly confidence: number; readonly contradictsClaimIds?: readonly string[];
}
export interface CoverageCell {
  readonly topicId: string; readonly dimension: string; readonly claimCount: number;
  readonly uniqueSourceCount: number; readonly avgConfidence: number; readonly hasContradiction: boolean;
  readonly status: 'missing' | 'thin' | 'contradictory' | 'covered';
}
export interface CoverageMap {
  readonly corpusId: string; readonly snapshotId: string; readonly dimensions: readonly string[];
  readonly cells: readonly CoverageCell[]; readonly generatedAt: string;
}
export type GapSeverity = 'low' | 'medium' | 'high' | 'critical';
export type GapKind = 'missing_coverage' | 'single_source_bias' | 'low_confidence' | 'contradiction';
export interface GapRecord {
  readonly gapId: string; readonly corpusId: string; readonly topicId: string; readonly dimension: string;
  readonly kind: GapKind; readonly severity: GapSeverity; readonly reason: string; readonly suggestedQuery: string;
  readonly status: 'open' | 'queued_for_enrichment' | 'resolved' | 'dismissed'; readonly createdAt: string;
}
