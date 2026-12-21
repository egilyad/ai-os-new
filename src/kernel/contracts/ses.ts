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
}

export type SesSessionStatus = 'created' | 'running' | 'paused' | 'completed' | 'failed';

export interface SesPersistedSession {
  readonly id: string;
  readonly config: SesConfig;
  readonly execution: SesExecutionSettings;
  readonly status: SesSessionStatus;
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
  claimForRun(sessionId: string, startedAt: string): Promise<SesPersistedSession | null>;
}
