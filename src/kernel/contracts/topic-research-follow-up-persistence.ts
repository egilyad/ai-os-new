import type { ResearchFollowUpCycle } from '../services/topic-research/research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from '../services/topic-research/research-follow-up-review';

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

export interface ResearchFollowUpPersistence {
  appendReviewHistory(history: ResearchFollowUpReviewHistory): Promise<void>;
  listReviewHistories(sessionId: string): Promise<readonly ResearchFollowUpReviewHistory[]>;
  appendCycle(cycle: ResearchFollowUpCycle, expectedSequence: number): Promise<ResearchFollowUpCycleRecord>;
  listCycles(sessionId: string): Promise<readonly ResearchFollowUpCycleRecord[]>;
}
