import type {
  TopicResearchOperationJournal,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPlan } from './research-follow-up-planner';
import type { ResearchFollowUpQueue } from './research-follow-up-prioritizer';
import type {
  ResearchFollowUpExecutionOutcome,
  ResearchFollowUpReviewDisposition,
  ResearchFollowUpReviewHistory,
} from './research-follow-up-review';
import { ResearchFollowUpExecutionDispatcher } from './research-follow-up-execution-dispatcher';
import { ResearchFollowUpOutcomeCheckpointCoordinator } from './research-follow-up-outcome-checkpoint-coordinator';
import { ResearchFollowUpReviewCoordinator } from './research-follow-up-review-coordinator';
import { assessResearchFollowUpRetry, type ResearchFollowUpRetryAssessment } from './research-follow-up-retry-policy';

export type ResearchFollowUpTaskLifecycleStatus =
  | 'queued' | 'running' | 'result_ready' | 'acknowledgement_pending'
  | 'completed_unreviewed' | 'accepted' | 'needs_review' | 'rejected'
  | 'blocked' | 'skipped' | 'failed';

export interface ResearchFollowUpTaskLifecycle {
  readonly taskId: string;
  readonly waveIndex: number;
  readonly status: ResearchFollowUpTaskLifecycleStatus;
  readonly attempts: number;
  readonly operationKey?: string;
  readonly reviewDisposition?: ResearchFollowUpReviewDisposition;
  readonly detail?: string;
  readonly retryAssessment: ResearchFollowUpRetryAssessment;
}

export type ResearchFollowUpCycleLifecycleStatus =
  | 'ready' | 'running' | 'waiting' | 'needs_review' | 'completed' | 'blocked' | 'failed';

export interface ResearchFollowUpCycleLifecycleSnapshot {
  readonly sessionId: string;
  readonly planId: string;
  readonly queueId: string;
  /** Revision used to calculate the immutable plan. */
  readonly sessionRevision: number;
  /** Current live session revision after any checkpoints and reviews. */
  readonly liveSessionRevision: number;
  readonly status: ResearchFollowUpCycleLifecycleStatus;
  readonly tasks: readonly ResearchFollowUpTaskLifecycle[];
  readonly reviewHistoryIds: readonly string[];
  readonly updatedAt: string;
}

function dispositionStatus(disposition: ResearchFollowUpReviewDisposition): ResearchFollowUpTaskLifecycleStatus {
  return disposition;
}

function cycleStatus(tasks: readonly ResearchFollowUpTaskLifecycle[]): ResearchFollowUpCycleLifecycleStatus {
  if (!tasks.length) return 'completed';
  const statuses = tasks.map(task => task.status);
  if (statuses.every(status => status === 'accepted' || status === 'skipped')) return 'completed';
  if (statuses.includes('running')) return 'running';
  if (statuses.some(status => status === 'result_ready' || status === 'acknowledgement_pending'
      || status === 'queued' || status === 'completed_unreviewed'
      || tasks.some(task => task.status === 'failed' && task.retryAssessment.decision === 'retry_eligible'))) return 'waiting';
  if (statuses.some(status => status === 'needs_review' || status === 'rejected')) return 'needs_review';
  if (statuses.some(status => status === 'blocked')) return 'blocked';
  if (statuses.some(status => status === 'failed')) return 'failed';
  return 'ready';
}

/**
 * Explicit lifecycle boundary for one follow-up plan. Execution remains opt-in:
 * runWave is called by a user-facing caller, while inspect reconstructs state
 * from the durable operation journal and append-only review history.
 */
export class ResearchFollowUpCycleExecutionLifecycle {
  constructor(
    private readonly dispatcher: ResearchFollowUpExecutionDispatcher,
    private readonly checkpoints: ResearchFollowUpOutcomeCheckpointCoordinator,
    private readonly reviews: ResearchFollowUpReviewCoordinator,
    private readonly journal: TopicResearchOperationJournal,
    private readonly sessions: TopicResearchSessionStore,
  ) {}

  async runWave(input: {
    readonly sessionId: string;
    readonly ownerId: string;
    readonly at: string;
    readonly staleBefore: string;
    readonly queue: ResearchFollowUpQueue;
    readonly plan: ResearchFollowUpPlan;
    readonly waveIndex: number;
    readonly execute: Parameters<ResearchFollowUpExecutionDispatcher['dispatchWave']>[0]['execute'];
    readonly project: Parameters<ResearchFollowUpOutcomeCheckpointCoordinator['checkpoint']>[0]['project'];
    readonly reviewId: string;
    readonly reviewedAt: string;
    readonly maxAttempts?: number;
  }): Promise<{
    readonly dispatch: Awaited<ReturnType<ResearchFollowUpExecutionDispatcher['dispatchWave']>>;
    readonly checkpointResults: readonly { readonly taskId: string; readonly status: string; readonly detail?: string }[];
    readonly reviewHistory?: ResearchFollowUpReviewHistory;
    readonly snapshot: ResearchFollowUpCycleLifecycleSnapshot;
  }> {
    const preflight = await this.inspect({
      sessionId: input.sessionId, queue: input.queue, plan: input.plan,
      updatedAt: input.at, maxAttempts: input.maxAttempts,
    });
    const selectedWave = input.plan.waves[input.waveIndex];
    if (!selectedWave) throw new Error(`Follow-up plan has no wave at index ${input.waveIndex}.`);
    const lifecycleByTask = new Map(preflight.tasks.map(task => [task.taskId, task]));
    for (const taskId of selectedWave.taskIds) {
      const task = lifecycleByTask.get(taskId);
      if (!task) throw new Error(`Follow-up lifecycle has no state for task ${taskId}.`);
      const decision = task.retryAssessment.decision;
      const explicitlyRequeuedAfterAcceptance = input.queue.tasks.find(item => item.id === taskId)
        ?.signals.includes('review_accepted_signal_persists') ?? false;
      if (decision === 'retry_exhausted' || decision === 'terminal_failure'
          || decision === 'in_progress'
          || decision === 'review_required' || decision === 'deferred'
          || (decision === 'accepted' && !explicitlyRequeuedAfterAcceptance)) {
        throw new Error(`Follow-up task ${taskId} cannot be dispatched: ${decision}. ${task.retryAssessment.reason}`);
      }
    }
    const dispatch = await this.dispatcher.dispatchWave({
      sessionId: input.sessionId, ownerId: input.ownerId, at: input.at,
      staleBefore: input.staleBefore, queue: input.queue, plan: input.plan,
      waveIndex: input.waveIndex, execute: input.execute, maxAttempts: input.maxAttempts,
    });
    const checkpointResults: { taskId: string; status: string; detail?: string }[] = [];
    const reviewable: ResearchFollowUpExecutionOutcome[] = [];

    for (const item of dispatch.items) {
      if (item.status === 'result_ready' && item.outcome) {
        const checkpoint = await this.checkpoints.checkpoint({
          sessionId: input.sessionId, item, at: input.at, project: input.project,
        });
        checkpointResults.push({ taskId: item.taskId, status: checkpoint.status, detail: checkpoint.detail });
        // Do not append a review while the journal is still result_ready.
        // Recovery must first reclaim the result and complete its fenced
        // acknowledgement; only then may review history advance the task.
        if (checkpoint.status === 'checkpointed' || checkpoint.status === 'already_checkpointed') {
          reviewable.push(item.outcome);
        }
      } else if (item.status === 'completed' && item.outcome) {
        // A completed journal entry is only possible after a prior durable checkpoint.
        reviewable.push(item.outcome);
      } else if (item.status === 'failed') {
        reviewable.push(item.outcome ?? { taskId: item.taskId, status: 'failed', detail: item.detail });
      } else if (item.status === 'blocked') {
        reviewable.push({ taskId: item.taskId, status: 'blocked', detail: item.detail });
      }
      // busy is deliberately not reviewed: it is still owned by another live worker.
    }

    let reviewHistory: ResearchFollowUpReviewHistory | undefined;
    if (reviewable.length) {
      const reviewed = await this.reviews.review({
        sessionId: input.sessionId, queue: input.queue, outcomes: reviewable,
        reviewedAt: input.reviewedAt, reviewId: input.reviewId,
      });
      reviewHistory = reviewed.history;
    }

    const snapshot = await this.inspect({
      sessionId: input.sessionId, queue: input.queue, plan: input.plan, updatedAt: input.reviewedAt,
    });
    return { dispatch, checkpointResults, reviewHistory, snapshot };
  }

  async inspect(input: {
    readonly sessionId: string;
    readonly queue: ResearchFollowUpQueue;
    readonly plan: ResearchFollowUpPlan;
    readonly updatedAt: string;
    readonly maxAttempts?: number;
  }): Promise<ResearchFollowUpCycleLifecycleSnapshot> {
    if (input.queue.sessionId !== input.sessionId || input.plan.sessionId !== input.sessionId
        || input.plan.queueId !== input.queue.id
        || !Number.isSafeInteger(input.queue.sessionRevision) || input.queue.sessionRevision < 0
        || !Number.isSafeInteger(input.plan.sessionRevision) || input.plan.sessionRevision < 0
        || input.plan.sessionRevision !== input.queue.sessionRevision) {
      throw new Error('Follow-up lifecycle inspection rejected mismatched session, queue or plan identity or revision.');
    }
    if (!Number.isFinite(Date.parse(input.updatedAt))) throw new Error('Follow-up lifecycle requires a valid timestamp.');
    const [records, histories, session] = await Promise.all([
      this.journal.listBySession(input.sessionId),
      this.reviews.listHistories(input.sessionId),
      this.sessions.get(input.sessionId),
    ]);
    if (!session) throw new Error(`Topic Research session not found: ${input.sessionId}`);
    const cycleNumber = Math.max(0, ...session.cycles.map(cycle => cycle.cycleNumber));
    const cycleRecords = records.filter(record => record.cycleNumber === cycleNumber);
    const queueCalculatedAt = Date.parse(input.queue.calculatedAt);
    const matchingHistories = (histories as readonly ResearchFollowUpReviewHistory[])
      .filter(history => history.queueId === input.queue.id || Date.parse(history.reviewedAt) <= queueCalculatedAt)
      .sort((a, b) => Date.parse(a.reviewedAt) - Date.parse(b.reviewedAt));
    const entries = new Map<string, ResearchFollowUpReviewHistory['entries'][number]>();
    for (const history of matchingHistories) {
      for (const entry of history.entries) entries.set(entry.taskId, entry);
    }
    const waveByTask = new Map<string, number>();
    input.plan.waves.forEach(wave => wave.taskIds.forEach(id => waveByTask.set(id, wave.waveIndex)));
    const blocked = new Set(input.plan.blocked.map(item => item.taskId));
    const tasks = input.queue.tasks.map(task => {
      const taskRecords = cycleRecords.filter(record => record.questionId === task.id);
      const operation = [...taskRecords]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
          || b.idempotencyKey.localeCompare(a.idempotencyKey))[0];
      const review = entries.get(task.id);
      let status: ResearchFollowUpTaskLifecycleStatus;
      if (review) status = dispositionStatus(review.disposition);
      else if (blocked.has(task.id)) status = 'blocked';
      else if (!operation) status = 'queued';
      else if (operation.status === 'completed') status = 'completed_unreviewed';
      else if (operation.status === 'result_ready') {
        const outcome = operation.result as ResearchFollowUpExecutionOutcome | undefined;
        const answerIds = new Set(session.answerRevisions.map(item => item.id));
        const sourceIds = new Set(session.sources.map(item => item.id));
        const resolutionIds = new Set((session.resolutionHistory ?? []).map(item => item.id));
        const answerRefs = outcome?.answerRevisionIds ?? [];
        const sourceRefs = outcome?.sourceIds ?? [];
        const resolutionRefs = outcome?.resolutionHistoryEntryIds ?? [];
        const allRefs = [...answerRefs, ...sourceRefs, ...resolutionRefs];
        const checkpointed = allRefs.length > 0
          && answerRefs.every(id => answerIds.has(id))
          && sourceRefs.every(id => sourceIds.has(id))
          && resolutionRefs.every(id => resolutionIds.has(id));
        status = checkpointed ? 'acknowledgement_pending' : 'result_ready';
      }
      else if (operation.status === 'running') status = 'running';
      else status = 'failed';
      const retryAssessment = assessResearchFollowUpRetry({
        records: taskRecords, reviewDisposition: review?.disposition, maxAttempts: input.maxAttempts,
      });
      return {
        taskId: task.id, waveIndex: waveByTask.get(task.id) ?? -1, status,
        attempts: retryAssessment.attempts, operationKey: operation?.idempotencyKey,
        reviewDisposition: review?.disposition,
        detail: review?.detail ?? operation?.error,
        retryAssessment,
      };
    });
    return {
      sessionId: input.sessionId, planId: input.plan.id, queueId: input.queue.id,
      sessionRevision: input.plan.sessionRevision, liveSessionRevision: session.revision,
      status: cycleStatus(tasks),
      tasks, reviewHistoryIds: matchingHistories.map(history => history.id), updatedAt: input.updatedAt,
    };
  }
}
