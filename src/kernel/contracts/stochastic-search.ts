import type { ITransaction } from './transaction';

export type StochasticResearchStatus =
    | 'created'
    | 'running'
    | 'stopping'
    | 'stopped'
    | 'completed'
    | 'completed_with_errors'
    | 'failed';

export type StochasticRunStatus = 'queued' | 'running' | 'completed' | 'failed';
export type StochasticFindingCategory =
    | 'fact'
    | 'observation'
    | 'idea'
    | 'hypothesis'
    | 'interpretation'
    | 'recommendation'
    | 'question'
    | 'limitation'
    | 'other';

export interface StochasticFindingRecord {
    id: string;
    researchId: string;
    analysisVersion: number;
    runId: string;
    sequence: number;
    verbatim: string;
    normalized: string;
    category: StochasticFindingCategory;
    qualifiers: string | null;
    sourceSegment: number;
    sourceStart: number;
    sourceEnd: number;
    heuristic: boolean;
    createdAt: number;
}
export interface StochasticResearchConfig {
    title: string;
    question: string;
    provider: string;
    model: string;
    runCount: number;
    concurrency: number;
    temperature: number;
    topP?: number;
    maxTokens: number;
    requestsPerMinute?: number;
    tokensPerMinute?: number;
    inputPricePerMillion?: number;
    outputPricePerMillion?: number;
    pricingUpdatedAt?: number;
}

export interface StochasticResearchRecord extends StochasticResearchConfig {
    id: string;
    status: StochasticResearchStatus;
    createdAt: number;
    updatedAt: number;
}

export interface StochasticRunRecord {
    id: string;
    researchId: string;
    sequence: number;
    status: StochasticRunStatus;
    provider: string;
    model: string;
    temperature: number;
    topP?: number;
    maxTokens: number;
    prompt: string;
    answer?: string;
    error?: string;
    attemptCount: number;
    createdAt: number;
    startedAt?: number;
    completedAt?: number;
    latencyMs?: number;
    tokens?: number;
    promptTokens?: number;
    completionTokens?: number;
    systemFingerprint?: string;
    finishReason?: string;
    extractionStatus?: 'pending' | 'running' | 'completed' | 'failed' | 'truncated';
    extractionError?: string;
    answerHash?: string;
}

export interface IStochasticSearchService {
    listResearches(): Promise<StochasticResearchRecord[]>;
    getResearch(id: string): Promise<StochasticResearchRecord | undefined>;
    getRuns(researchId: string): Promise<StochasticRunRecord[]>;
    getFindings(researchId: string, analysisVersion?: number): Promise<StochasticFindingRecord[]>;
    createResearch(
        config: StochasticResearchConfig,
        tx?: ITransaction,
    ): Promise<StochasticResearchRecord>;
    runResearch(id: string, tx?: ITransaction): Promise<void>;
    resumeResearch(id: string, tx?: ITransaction): Promise<void>;
    stopResearch(id: string, tx?: ITransaction): Promise<void>;
    extractFindings(id: string, tx?: ITransaction): Promise<void>;
    isResearchActive(id: string): boolean;
}

export interface IStochasticFindingStorage {
    getFindings(researchId: string, analysisVersion: number): Promise<StochasticFindingRecord[]>;
    putFindings(findings: StochasticFindingRecord[]): Promise<void>;
}

export interface IStochasticSearchStorage {
    listResearches(): Promise<StochasticResearchRecord[]>;
    getResearch(id: string): Promise<StochasticResearchRecord | undefined>;
    getRuns(researchId: string): Promise<StochasticRunRecord[]>;
    createResearch(research: StochasticResearchRecord, runs: StochasticRunRecord[]): Promise<void>;
    updateResearch(
        id: string,
        changes: Partial<Pick<StochasticResearchRecord, 'status' | 'updatedAt'>>,
    ): Promise<void>;
    updateRun(
        id: string,
        changes: Partial<
            Pick<
                StochasticRunRecord,
                | 'status'
                | 'error'
                | 'attemptCount'
                | 'startedAt'
                | 'completedAt'
                | 'latencyMs'
                | 'tokens'
                | 'promptTokens'
                | 'completionTokens'
                | 'systemFingerprint'
                | 'finishReason'
                | 'answer'
                | 'answerHash'
                | 'extractionStatus'
                | 'extractionError'
            >
        >,
    ): Promise<void>;
}
