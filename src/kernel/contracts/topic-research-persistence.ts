import type {
  CoverageMatrixSnapshot,
  QuestionGrid,
} from './topic-research-system';

export type TopicResearchSessionStatus = 'draft' | 'ready' | 'running' | 'paused' | 'completed' | 'failed';

export interface TopicProfileNode {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly parentId?: string;
  readonly tags: readonly string[];
}

export interface TopicProfileSnapshot {
  readonly version: number;
  readonly nodes: readonly TopicProfileNode[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TopicAnswerRevision {
  readonly id: string;
  readonly questionId: string;
  readonly revision: number;
  readonly epistemicStatus: import('./topic-research-system').EpistemicResearchStatus;
  readonly content: string;
  readonly claimIds: readonly string[];
  readonly claimSourceLinks: readonly { readonly claimId: string; readonly sourceRefId: string }[];
  readonly sourceRefIds: readonly string[];
  /** Exact textual matches only; not a semantic verification verdict. */
  readonly quoteEvidence?: readonly {
    readonly claimId: string; readonly sourceRefId: string; readonly quote: string;
    readonly status: 'exact_match'; readonly start: number; readonly end: number;
    readonly uri: string; readonly retrievedAt: string;
  }[];
  /** Provisional semantic assessments, not independently verified facts. */
  readonly evidenceVerifications?: readonly import('../services/topic-research/topic-evidence-verification').ClaimVerification[];
  readonly contradictions?: readonly import('../services/topic-research/topic-contradiction-detector').TopicContradiction[];
  readonly depthLevel: 0 | 1 | 2 | 3;
  readonly perspectiveTags: readonly string[];
  readonly implementationEvidenceIds: readonly string[];
  readonly unresolvedContradictionIds: readonly string[];
  readonly crossCheckRecorded: boolean;
  readonly knownUnknowns: readonly string[];
  readonly createdAt: string;
  readonly createdBy: string;
}

export interface TopicSourceReference {
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  readonly publisher?: string;
  readonly originClusterId?: string;
  readonly publicationDate?: string;
  readonly retrievedAt: string;
  readonly contentHash?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface TopicResearchCycle {
  readonly cycleNumber: number;
  readonly status: 'planned' | 'running' | 'paused' | 'completed' | 'failed';
  readonly gridVersion: number;
  readonly startedAt: string;
  readonly updatedAt: string;
  readonly completedAt?: string;
  readonly checkpoint?: Readonly<Record<string, unknown>>;
}

export interface TopicResearchRunLease {
  readonly ownerId: string;
  readonly fencingEpoch: number;
  readonly acquiredAt: string;
}

/** Append-only review history; reopening never erases earlier decisions. */
export interface TopicResolutionHistoryEntry {
  readonly id: string;
  readonly contradictionId: string;
  readonly action: 'review' | 'reopen';
  readonly outcome: 'unresolved' | 'scope_difference' | 'resolved';
  readonly reason: string;
  readonly reviewedBy: string;
  readonly at: string;
  readonly followUpClaimId?: string;
  readonly evidenceRefs: readonly { readonly sourceRefId: string; readonly start: number; readonly end: number }[];
}

export interface TopicResearchSessionRecord {
  readonly id: string;
  readonly title: string;
  readonly status: TopicResearchSessionStatus;
  readonly profile: TopicProfileSnapshot;
  readonly grid: QuestionGrid;
  readonly answerRevisions: readonly TopicAnswerRevision[];
  readonly sources: readonly TopicSourceReference[];
  readonly coverageSnapshots: readonly CoverageMatrixSnapshot[];
  readonly resolutionHistory?: readonly TopicResolutionHistoryEntry[];
  readonly cycles: readonly TopicResearchCycle[];
  readonly runLease?: TopicResearchRunLease;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly errorMessage?: string;
}

export interface TopicResearchSessionStore {
  create(session: TopicResearchSessionRecord): Promise<void>;
  get(sessionId: string): Promise<TopicResearchSessionRecord | null>;
  list(): Promise<readonly TopicResearchSessionRecord[]>;
  saveCheckpoint(session: TopicResearchSessionRecord, expectedRevision: number): Promise<void>;
  claimForRun(sessionId: string, startedAt: string, ownerId: string): Promise<TopicResearchSessionRecord | null>;
  recoverRunningSession(
    sessionId: string, expectedEpoch: number, startedAt: string, ownerId: string,
  ): Promise<TopicResearchSessionRecord | null>;
  saveOwned(
    session: TopicResearchSessionRecord, ownerId: string, fencingEpoch: number,
  ): Promise<boolean>;
}


export type TopicResearchOperationStatus = 'running' | 'result_ready' | 'completed' | 'failed';

export interface TopicResearchOperationRecord<TResult = unknown> {
  readonly idempotencyKey: string;
  readonly sessionId: string;
  readonly cycleNumber: number;
  readonly questionId: string;
  readonly requestHash: string;
  readonly status: TopicResearchOperationStatus;
  readonly ownerId: string;
  readonly fencingEpoch: number;
  readonly attempts: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly result?: TResult;
  readonly resultRef?: string;
  readonly error?: string;
  readonly retryable?: boolean;
}

export type TopicResearchOperationAcquireResult<TResult = unknown> =
  | { readonly kind: 'acquired'; readonly record: TopicResearchOperationRecord<TResult> }
  | { readonly kind: 'result_ready'; readonly record: TopicResearchOperationRecord<TResult> }
  | { readonly kind: 'completed'; readonly record: TopicResearchOperationRecord<TResult> }
  | { readonly kind: 'busy'; readonly record: TopicResearchOperationRecord<TResult> }
  | { readonly kind: 'failed'; readonly record: TopicResearchOperationRecord<TResult> };

export interface TopicResearchOperationJournal {
  acquire<TResult = unknown>(input: {
    readonly idempotencyKey: string;
    readonly sessionId: string;
    readonly cycleNumber: number;
    readonly questionId: string;
    readonly requestHash: string;
    readonly ownerId: string;
    readonly at: string;
    readonly staleBefore: string;
  }): Promise<TopicResearchOperationAcquireResult<TResult>>;
  saveResult<TResult = unknown>(
    idempotencyKey: string, ownerId: string, fencingEpoch: number, result: TResult, at: string,
  ): Promise<boolean>;
  complete(
    idempotencyKey: string, ownerId: string, fencingEpoch: number, resultRef: string, at: string,
  ): Promise<boolean>;
  fail(
    idempotencyKey: string, ownerId: string, fencingEpoch: number,
    error: string, retryable: boolean, at: string,
  ): Promise<boolean>;
  listBySession(sessionId: string): Promise<readonly TopicResearchOperationRecord[]>;
}

export interface CreateTopicResearchSessionInput {
  readonly id: string;
  readonly gridId: string;
  readonly profileNodeId: string;
  readonly title: string;
  readonly topicTitle: string;
  readonly at: string;
}

export interface UpdateTopicResearchQuestionGridInput {
  readonly sessionId: string;
  readonly expectedRevision: number;
  readonly grid: QuestionGrid;
  readonly at: string;
}

export interface TopicResearchSessionCommandService {
  createSession(input: CreateTopicResearchSessionInput): Promise<TopicResearchSessionRecord>;
  updateQuestionGrid(input: UpdateTopicResearchQuestionGridInput): Promise<TopicResearchSessionRecord>;
}

