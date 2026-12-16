import type { StochasticFindingRecord } from './stochastic-search';

export interface StochasticAnalysisConfigRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    tauMid: number;
    tauHigh: number;
    maxJudgeCalls: number;
    embeddingModel: string;
    createdAt: number;
}

export interface StochasticEmbeddingRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    findingId: string;
    model: string;
    vector: Float32Array;
    createdAt: number;
}

export type SimilarityDecision = 'auto_merge' | 'llm_merge' | 'keep' | 'pending';
export interface StochasticSimilarityPairRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    leftFindingId: string;
    rightFindingId: string;
    cosine: number;
    negationGuard: boolean;
    decision: SimilarityDecision;
    confidence?: number;
    differences?: string;
}

export interface StochasticMergeGroupRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    representativeId: string;
    memberFindingIds: string[];
    occurrenceCount: number;
    verbatimVariants: string[];
    differences: string[];
}

export type ContradictionVerdict =
    | 'equivalent'
    | 'contradicting'
    | 'complementary-different-conditions'
    | 'version-or-time-specific'
    | 'perspective-difference'
    | 'unrelated'
    | 'pending';
export type ContradictionReviewStatus =
    'pending' | 'potential_contradiction' | 'confirmed_contradiction' | 'dismissed';
export interface StochasticContradictionRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    leftFindingId: string;
    rightFindingId: string;
    verdict: ContradictionVerdict;
    confidence: number;
    reason: string;
    status: ContradictionReviewStatus;
    updatedAt: number;
}

export interface StochasticClusterRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    label: string;
    memberFindingIds: string[];
    createdAt: number;
}

export interface StochasticAnalysisStageRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    stage: 'embedding' | 'deduplication' | 'contradictions' | 'clustering' | 'synthesis' | 'export';
    status: 'queued' | 'running' | 'completed' | 'failed' | 'stopped';
    processed: number;
    total: number;
    error?: string;
    updatedAt: number;
}

export interface StochasticSynthesisRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    sectionId: string;
    content: string;
    tokens: number;
    model: string;
    createdAt: number;
}

export interface SimilarityCandidate {
    left: StochasticFindingRecord;
    right: StochasticFindingRecord;
    cosine: number;
    negationGuard: boolean;
}
