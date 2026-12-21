import type { ILifecycle } from './lifecycle';

export interface GeminiResearchEvidenceRef {
    evidenceId: string;
    source: GeminiResearchSource;
}

export interface GeminiResearchPosition {
    label: string;
    summary: string;
    /** Exact retrieved source IDs supporting this position. */
    evidence: GeminiResearchEvidenceRef[];
}

export interface GeminiResearchTension {
    topic: string;
    description: string;
    positions: GeminiResearchPosition[];
    unresolvedQuestions: string[];
    status: 'unresolved';
}

export interface GeminiEnhancedSearchResult {
    query: string;
    answer: string;
    /** Explicitly indicates that this answer was generated without external retrieval. */
    evidenceMode: 'retrieved_context' | 'model_knowledge_only';
    /** Only records returned by retrieval adapters; metadata/snippets are not independently corroborated. */
    sources: GeminiResearchSource[];
    /** Present when the retrieval layer failed as a whole; synthesis may still be model-only. */
    retrievalWarning?: string;
    /** Conflicting positions grounded in distinct retrieved records; never model-invented citations. */
    tensions: GeminiResearchTension[];
    latency: number;
}

export interface GeminiResearchSource {
    title: string;
    uri: string;
    snippet: string;
    relevanceScore: number;
    sourceType: string;
    retrievedAt: number;
    corroboration: 'not_independently_verified';
}

export interface GeminiClaimEvidence extends GeminiResearchSource {
    evidenceId: string;
}

export interface GeminiClaimAnalysis {
    claimId: string;
    claim: string;
    assessment: 'supported' | 'contradicted' | 'unverifiable' | 'partially_supported';
    /** Subjective model score; not a calibrated probability. Zero when no evidence is cited. */
    confidence: number;
    reasoning: string;
    evidenceMode: 'retrieved_context' | 'model_knowledge_only';
    /** Only source records supplied by the retrieval registry and cited by valid evidence ID. */
    evidence: GeminiClaimEvidence[];
    suggestedCorrection?: string;
}

export interface GeminiEnhancedSummary {
    sessionId: string;
    title: string;
    abstract: string;
    keyFindings: string[];
    methodology: string;
    limitations: string[];
    futureWork: string[];
}

export interface GeminiPeerReviewOutput {
    originality: number;
    methodology: number;
    clarity: number;
    significance: number;
    overall: number;
    recommendation: 'accept' | 'minor_revision' | 'major_revision' | 'reject';
    summary: string;
    comments: Array<{
        section: string;
        type: 'major_issue' | 'minor_issue' | 'question' | 'suggestion' | 'praise';
        severity: 'critical' | 'major' | 'minor' | 'cosmetic';
        comment: string;
    }>;
}

export interface GeminiAnomalyEvidenceRef {
    evidenceId: string;
    source: GeminiResearchSource;
}

export interface GeminiAnomalyClaimRef {
    claimId: string;
    text: string;
}

export interface GeminiAnomalyResult {
    status: 'complete' | 'inconclusive' | 'failed';
    anomalies: Array<{
        type: 'contradiction' | 'data_gap' | 'methodology_flaw' | 'source_bias';
        severity: 'critical' | 'warning' | 'info';
        /** observed = directly present in retrieved/session evidence; inferred = reasoned from evidence; hypothesis = requires verification. */
        evidenceBasis: 'observed' | 'inferred' | 'hypothesis';
        description: string;
        evidence: GeminiAnomalyEvidenceRef[];
        affectedClaims: GeminiAnomalyClaimRef[];
        unresolvedQuestions: string[];
        recommendation: string;
    }>;
}

export interface GeminiIntegrityEvidence {
    integrityId: string;
    title: string;
    uri: string;
    snippet: string;
    sourceType: string;
    retrievedAt: number;
    corroboration: 'not_independently_verified';
    ageDays: number | null;
    freshness: 'fresh' | 'recent' | 'stale' | 'unknown';
    sourceClusterId: string;
    sourceClusterReason: 'doi' | 'arxiv' | 'domain';
    references: Array<{ surface: 'fact_check' | 'tension' | 'anomaly'; referenceId: string }>;
}

export interface GeminiEvidenceIntegrityReport {
    status: 'complete' | 'inconclusive';
    evidence: GeminiIntegrityEvidence[];
    claims: Array<{
        claimId: string;
        claim: string;
        assessment: GeminiClaimAnalysis['assessment'];
        confidence: number;
        evidenceContext: {
            citedSourceCount: number;
            distinctDomainCount: number;
            sourceDiversity: 'none' | 'single_domain' | 'multiple_domains_unverified';
            freshness: 'fresh' | 'recent' | 'stale' | 'unknown';
        };
        integrityEvidenceIds: string[];
    }>;
    tensions: Array<{
        topic: string;
        status: 'unresolved';
        positions: Array<{ label: string; summary: string; integrityEvidenceIds: string[] }>;
    }>;
    anomalies: Array<{
        type: GeminiAnomalyResult['anomalies'][number]['type'];
        severity: GeminiAnomalyResult['anomalies'][number]['severity'];
        evidenceBasis: GeminiAnomalyResult['anomalies'][number]['evidenceBasis'];
        description: string;
        integrityEvidenceIds: string[];
        affectedClaimIds: string[];
        unresolvedQuestions: string[];
    }>;
}

export interface IGeminiResearchService extends ILifecycle {
    readonly isAvailable: boolean;
    enhancedSearch(query: string): Promise<GeminiEnhancedSearchResult>;
    analyzeClaims(sessionId: string): Promise<GeminiClaimAnalysis[]>;
    generateEnhancedSummary(sessionId: string): Promise<GeminiEnhancedSummary>;
    detectAnomalies(sessionId: string): Promise<GeminiAnomalyResult>;
    runEnhancedPeerReview(sessionId: string): Promise<GeminiPeerReviewOutput>;
}
