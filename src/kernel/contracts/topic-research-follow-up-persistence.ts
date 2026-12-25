import type { ResearchFollowUpCycle } from '../services/topic-research/research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from '../services/topic-research/research-follow-up-review';
import type { TopicResearchOperationRecord } from './topic-research-persistence';


/** Immutable terminal record for one executed follow-up cycle. */
export type ResearchFollowUpFinalizationStatus = 'completed' | 'needs_review' | 'blocked' | 'failed';

export interface ResearchFollowUpFinalization {
  readonly id: string;
  readonly sessionId: string;
  readonly cycleNumber: number;
  readonly cycleId: string;
  readonly planId: string;
  readonly queueId: string;
  /** Live session revision at the moment the cycle was finalized. */
  readonly sessionRevision: number;
  /** Original session revision used to calculate the persisted cycle plan. */
  readonly planSessionRevision: number;
  readonly status: ResearchFollowUpFinalizationStatus;
  readonly finalizedAt: string;
  readonly taskCounts: {
    readonly total: number;
    readonly accepted: number;
    readonly skipped: number;
    readonly needsReview: number;
    readonly rejected: number;
    readonly blocked: number;
    readonly failed: number;
  };
  readonly taskIds: readonly string[];
  readonly reasons: readonly string[];
}

export interface ResearchFollowUpFinalizationRecord extends ResearchFollowUpFinalization {
  /** Monotonic per-session sequence, independent of cycle and session revisions. */
  readonly sequence: number;
}

/** Immutable persisted snapshot of a calculated follow-up cycle. */
export interface ResearchFollowUpCycleRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  /** Monotonic per-session persistence sequence, independent of session revision. */
  readonly sequence: number;
  readonly calculatedAt: string;
  readonly cycle: ResearchFollowUpCycle;
}

export type ResearchFollowUpJournalGuard = Pick<TopicResearchOperationRecord,
  'idempotencyKey' | 'sessionId' | 'cycleNumber' | 'questionId' | 'status'
  | 'ownerId' | 'fencingEpoch' | 'attempts' | 'updatedAt' | 'retryable'>;

export interface ResearchFollowUpPersistence {
  appendReviewHistory(history: ResearchFollowUpReviewHistory): Promise<void>;
  listReviewHistories(sessionId: string): Promise<readonly ResearchFollowUpReviewHistory[]>;
  appendCycle(cycle: ResearchFollowUpCycle, expectedSequence: number): Promise<ResearchFollowUpCycleRecord>;
  listCycles(sessionId: string): Promise<readonly ResearchFollowUpCycleRecord[]>;
  appendFinalization(
    finalization: ResearchFollowUpFinalization,
    expectedSequence: number,
    expectedOperations: readonly ResearchFollowUpJournalGuard[],
  ): Promise<ResearchFollowUpFinalizationRecord>;
  listFinalizations(sessionId: string): Promise<readonly ResearchFollowUpFinalizationRecord[]>;
}
