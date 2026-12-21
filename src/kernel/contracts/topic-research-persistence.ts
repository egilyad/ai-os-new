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

export interface TopicResearchSessionRecord {
  readonly id: string;
  readonly title: string;
  readonly status: TopicResearchSessionStatus;
  readonly profile: TopicProfileSnapshot;
  readonly grid: QuestionGrid;
  readonly answerRevisions: readonly TopicAnswerRevision[];
  readonly sources: readonly TopicSourceReference[];
  readonly coverageSnapshots: readonly CoverageMatrixSnapshot[];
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
