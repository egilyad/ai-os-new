import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';
import {
  prioritizeResearchFollowUps,
  type ResearchFollowUpQueue,
} from './research-follow-up-prioritizer';
import {
  applyResearchFollowUpFeedback,
  type ResearchFollowUpFeedbackResult,
} from './research-follow-up-feedback';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import {
  planResearchFollowUps,
  type ResearchFollowUpPlan,
} from './research-follow-up-planner';

export interface ResearchFollowUpCycle {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  readonly calculatedAt: string;
  readonly freshQueue: ResearchFollowUpQueue;
  readonly feedback: ResearchFollowUpFeedbackResult;
  readonly plan: ResearchFollowUpPlan;
}

/**
 * Pure cycle composition: current evidence signals -> prioritized queue ->
 * append-only review feedback -> dependency-aware plan. Execution and
 * persistence remain explicit caller responsibilities.
 */
export function buildResearchFollowUpCycle(input: {
  readonly session: TopicResearchSessionRecord;
  readonly coverage: CoverageMatrixSnapshot;
  readonly contradictions: ContradictionCoverageSnapshot;
  readonly reviewHistories: readonly ResearchFollowUpReviewHistory[];
  readonly calculatedAt: string;
  readonly maxTasksPerWave?: number;
}): ResearchFollowUpCycle {
  const { session, coverage, contradictions, reviewHistories, calculatedAt } = input;
  if (!Number.isFinite(Date.parse(calculatedAt))) throw new Error('Follow-up cycle requires a valid timestamp.');
  const freshQueue = prioritizeResearchFollowUps({ session, coverage, contradictions, calculatedAt });
  const feedback = applyResearchFollowUpFeedback({ freshQueue, reviewHistories });
  const plan = planResearchFollowUps({
    session, queue: feedback.queue, calculatedAt, maxTasksPerWave: input.maxTasksPerWave,
  });
  return {
    id: `research-follow-up-cycle:v1:${session.id}:r${session.revision}:${freshQueue.id}`,
    sessionId: session.id, sessionRevision: session.revision, calculatedAt,
    freshQueue, feedback, plan,
  };
}
