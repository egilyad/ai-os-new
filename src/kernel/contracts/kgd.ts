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


export type KgdGapStatus = GapRecord['status'];

export interface KgdAnalysisRecord {
  readonly analysisId: string;
  readonly corpus: CorpusRef;
  readonly topicIds: readonly string[];
  readonly coverageMap: CoverageMap;
  readonly gaps: readonly GapRecord[];
  /** Immutable extraction and verification evidence used to produce this analysis. */
  readonly evidence?: KgdAnalysisEvidence;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface KgdAnalysisStore {
  create(record: KgdAnalysisRecord): Promise<void>;
  get(analysisId: string): Promise<KgdAnalysisRecord | null>;
  list(): Promise<KgdAnalysisRecord[]>;
  save(record: KgdAnalysisRecord, expectedUpdatedAt: string): Promise<void>;
}


export type KgdClaimCategory =
  | 'fact'
  | 'observation'
  | 'hypothesis'
  | 'interpretation'
  | 'recommendation'
  | 'limitation'
  | 'question'
  | 'other';

export interface KgdClaimEvidence {
  readonly quote: string;
  /** UTF-16 offsets into the exact sourceText supplied to the extractor. */
  readonly startOffset: number;
  readonly endOffset: number;
  readonly sourceVersion?: string;
  readonly sourceHash?: string;
}

export interface KgdSourceDocument {
  readonly sourceId: string;
  readonly text: string;
  readonly version?: string;
  readonly contentHash?: string;
}

export interface KgdClaimsExtractionResult {
  readonly claims: readonly (ExtractedClaim & {
    readonly category: KgdClaimCategory;
    readonly normalizedText: string;
    readonly qualifiers: string | null;
    readonly evidence: KgdClaimEvidence;
    readonly extraction: {
      readonly provider: string;
      readonly model: string;
      readonly extractedAt: string;
    };
  })[];
  readonly provider: string;
  readonly model: string;
  readonly extractedAt: string;
}


export type KgdClaimRelation = 'supports' | 'contradicts' | 'related' | 'insufficient_evidence';

export interface KgdClaimAssessment {
  readonly assessmentId: string;
  readonly leftClaimId: string;
  readonly rightClaimId: string;
  readonly relation: KgdClaimRelation;
  readonly rationale: string;
  readonly confidence: number;
  readonly provider: string;
  readonly model: string;
  readonly assessedAt: string;
}

export interface KgdCrossCheckResult {
  readonly assessments: readonly KgdClaimAssessment[];
  readonly provider: string;
  readonly model: string;
  readonly assessedAt: string;
}


export interface KgdAnalysisEvidence {
  readonly claims: KgdClaimsExtractionResult;
  readonly crossCheck: KgdCrossCheckResult;
}
