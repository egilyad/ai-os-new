import type { AnalysisDatasetItem, AnalysisDatasetMeta } from './stochastic-analysis-dataset-port';

export interface SesReferenceItem {
  readonly sourceKind: AnalysisDatasetMeta['sourceKind'];
  readonly itemId: string;
  readonly status: AnalysisDatasetItem['status'];
  readonly outputText: string;
  readonly score?: number;
  readonly rejectionReason?: string;
  readonly createdAt: string;
}

export interface SesAcceptedItem {
  readonly id: string;
  readonly step: number;
  readonly summary: string;
  readonly fingerprint: string;
  readonly score: number;
  readonly content: string;
  readonly acceptedAt: string;
}

export interface SesIterationAttempt {
  readonly step: number;
  readonly attempt: number;
  readonly candidateSummary: string;
  readonly candidateContent: string;
  readonly fingerprint: string;
  readonly score: number;
  readonly accepted: boolean;
  readonly attemptedAt: string;
  readonly rejectionReason?: string;
}

export interface SesConfig {
  readonly targetCount: number;
  readonly maxAttemptsPerStep: number;
  readonly maxTotalAttempts: number;
  readonly maxHistoryItems: number;
  readonly minScoreThreshold: number;
  readonly similarityDuplicateThreshold: number;
}

export type SesStopReason =
  | 'target_reached'
  | 'max_attempts_per_step'
  | 'max_total_attempts'
  | 'aborted'
  | 'executor_error';

export interface SesRunResult {
  readonly accepted: readonly SesAcceptedItem[];
  readonly attempts: readonly SesIterationAttempt[];
  readonly stopReason: SesStopReason;
  readonly totalAttempts: number;
  readonly rejectedDuplicates: number;
  readonly errorMessage?: string;
}

export interface SesRunCheckpoint {
  readonly accepted: readonly SesAcceptedItem[];
  readonly attempts: readonly SesIterationAttempt[];
  readonly totalAttempts: number;
  readonly rejectedDuplicates: number;
}

export interface SesCandidateProposal {
  readonly summary: string;
  readonly content: string;
  readonly score: number;
  readonly tags?: readonly string[];
}

export interface SesIterationContext {
  readonly step: number;
  readonly attempt: number;
  readonly acceptedHistory: readonly SesAcceptedItem[];
  readonly excludedFingerprints: readonly string[];
  readonly referenceItems?: readonly SesReferenceItem[];
  readonly lastRejectionReason?: string;
}

export interface SesIterationExecutor {
  generateCandidate(ctx: SesIterationContext, signal?: AbortSignal): Promise<SesCandidateProposal>;
}

export interface SesExecutionSettings {
  readonly question: string;
  readonly provider: string;
  readonly model: string;
  readonly maxTokens: number;
  readonly requestsPerMinute: number;
  readonly tokensPerMinute: number;
  readonly temperature?: number;
  readonly topP?: number;
  /** Optional source dataset whose bounded snapshot is retained as reference context, never accepted history. */
  readonly referenceDatasetId?: string;
}

export type SesSessionStatus = 'created' | 'running' | 'paused' | 'completed' | 'failed';

export interface SesRunLease {
  readonly ownerId: string;
  readonly fencingEpoch: number;
  readonly acquiredAt: string;
}

export interface SesPersistedSession {
  readonly id: string;
  readonly config: SesConfig;
  readonly execution: SesExecutionSettings;
  readonly referenceItems?: readonly SesReferenceItem[];
  readonly status: SesSessionStatus;
  /** Durable ownership token; fencingEpoch increases on every claim or recovery. */
  readonly runLease?: SesRunLease;
  readonly accepted: readonly SesAcceptedItem[];
  readonly attempts: readonly SesIterationAttempt[];
  readonly totalAttempts: number;
  readonly rejectedDuplicates: number;
  readonly stopReason?: SesStopReason;
  readonly errorMessage?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SesSessionStore {
  create(session: SesPersistedSession): Promise<void>;
  get(sessionId: string): Promise<SesPersistedSession | null>;
  list(): Promise<readonly SesPersistedSession[]>;
  save(session: SesPersistedSession): Promise<void>;
  /** Atomically claims a non-running session; returns null when another worker owns it. */
  claimForRun(sessionId: string, startedAt: string, ownerId?: string): Promise<SesPersistedSession | null>;
  /** Atomically applies a resumed budget and claims the same paused/failed epoch. */
  claimForResume(
    sessionId: string, expectedEpoch: number, config: SesConfig, startedAt: string, ownerId: string,
  ): Promise<SesPersistedSession | null>;
  /** Explicit takeover of a stuck running session. The expected epoch prevents stale UI recovery. */
  recoverRunningSession?(
    sessionId: string, expectedEpoch: number, startedAt: string, ownerId: string,
  ): Promise<SesPersistedSession | null>;
  /** Atomically persists only while the caller still owns the current fencing epoch. */
  saveOwned?(session: SesPersistedSession, ownerId: string, fencingEpoch: number): Promise<boolean>;
}
