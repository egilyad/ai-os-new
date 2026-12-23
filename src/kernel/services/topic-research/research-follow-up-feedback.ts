import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';
import type {
  ResearchFollowUpReviewDisposition,
  ResearchFollowUpReviewHistory,
  ResearchFollowUpReviewEntry,
} from './research-follow-up-review';

export interface ResearchFollowUpFeedbackResult {
  readonly queue: ResearchFollowUpQueue;
  readonly acceptedTaskIds: readonly string[];
  readonly retryTaskIds: readonly string[];
  readonly deferredTaskIds: readonly string[];
  readonly reviewByTaskId: Readonly<Record<string, ResearchFollowUpReviewDisposition>>;
  readonly explanations: Readonly<Record<string, string>>;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

/**
 * Applies review feedback to a newly calculated queue. Accepted work is
 * suppressed; incomplete/rejected work remains eligible with explicit retry
 * signals; blocked/skipped work is deferred. It never edits coverage, Grid,
 * review history or starts execution.
 */
export function applyResearchFollowUpFeedback(input: {
  readonly freshQueue: ResearchFollowUpQueue;
  /** Histories are supplied in append order, oldest first. */
  readonly reviewHistories: readonly ResearchFollowUpReviewHistory[];
}): ResearchFollowUpFeedbackResult {
  const { freshQueue, reviewHistories } = input;
  const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
  const stringList = (value: unknown): value is readonly string[] =>
    Array.isArray(value) && value.every(nonEmpty);
  const dispositions: readonly string[] = ['accepted', 'needs_review', 'rejected', 'blocked', 'skipped'];
  const executionStatuses: readonly string[] = ['completed', 'partial', 'failed', 'blocked', 'skipped'];
  const taskKinds: readonly string[] = ['resolve_contradiction', 'fill_coverage_gap',
    'refresh_stale_sources', 'improve_source_independence', 'investigate_known_unknown'];
  if (!freshQueue || !nonEmpty(freshQueue.sessionId) || !nonEmpty(freshQueue.id)
      || !Number.isSafeInteger(freshQueue.sessionRevision) || freshQueue.sessionRevision < 0
      || !Number.isFinite(Date.parse(freshQueue.calculatedAt)) || !Array.isArray(freshQueue.tasks)
      || !Array.isArray(reviewHistories)) {
    throw new Error('Feedback requires a valid fresh queue.');
  }
  const queueTaskIds = new Set<string>();
  for (const task of freshQueue.tasks) {
    if (!task || !nonEmpty(task.id) || queueTaskIds.has(task.id) || !taskKinds.includes(task.kind)
        || !Number.isFinite(task.priority) || task.priority < 0 || task.priority > 1
        || !stringList(task.questionIds) || !stringList(task.contradictionIds)
        || !stringList(task.sourceIds) || !Array.isArray(task.dimensions)
        || !nonEmpty(task.profileNodeId) || !nonEmpty(task.explanation) || !stringList(task.signals)) {
      throw new Error('Fresh queue contains an invalid task or duplicate task ID.');
    }
    queueTaskIds.add(task.id);
  }
  const latest = new Map<string, ResearchFollowUpReviewEntry>();
  const historyIds = new Set<string>();
  const entryIds = new Set<string>();
  for (const history of reviewHistories) {
    if (!history || !nonEmpty(history.id) || !nonEmpty(history.sessionId) || !nonEmpty(history.queueId)
        || !Number.isSafeInteger(history.sessionRevision) || history.sessionRevision < 0
        || !Array.isArray(history.entries)) {
      throw new Error('Review history is malformed.');
    }
    if (historyIds.has(history.id)) {
      throw new Error(`Duplicate review history ID: ${history.id}.`);
    }
    historyIds.add(history.id);
    if (history.sessionId !== freshQueue.sessionId || history.sessionRevision > freshQueue.sessionRevision) {
      throw new Error('Review history belongs to another session or a future session revision.');
    }
    if (!Number.isFinite(Date.parse(history.reviewedAt))) throw new Error('Review history has an invalid timestamp.');
    for (const entry of history.entries) {
      if (!entry || !nonEmpty(entry.id) || entryIds.has(entry.id) || !nonEmpty(entry.taskId)
          || !taskKinds.includes(entry.kind) || !dispositions.includes(entry.disposition)
          || !executionStatuses.includes(entry.executionStatus)
          || !stringList(entry.acceptedCriteria) || !stringList(entry.missingCriteria)
          || !stringList(entry.answerRevisionIds) || !stringList(entry.sourceIds)
          || !stringList(entry.resolutionHistoryEntryIds) || !nonEmpty(entry.detail)
          || !Number.isFinite(Date.parse(entry.reviewedAt))) {
        throw new Error('Review history contains an invalid or duplicate entry.');
      }
      if ((entry.executionStatus === 'failed' && entry.disposition !== 'rejected')
          || (entry.executionStatus === 'blocked' && entry.disposition !== 'blocked')
          || (entry.executionStatus === 'skipped' && entry.disposition !== 'skipped')
          || (entry.executionStatus === 'partial' && entry.disposition !== 'needs_review')
          || (entry.disposition === 'accepted' && entry.missingCriteria.length > 0)) {
        throw new Error('Review disposition does not match execution status or criteria.');
      }
      entryIds.add(entry.id);
      latest.set(entry.taskId, entry);
    }
  }

  const seen = new Set<string>();
  const acceptedTaskIds: string[] = [];
  const retryTaskIds: string[] = [];
  const deferredTaskIds: string[] = [];
  const reviewByTaskId: Record<string, ResearchFollowUpReviewDisposition> = {};
  const explanations: Record<string, string> = {};
  const tasks: ResearchFollowUpTask[] = [];

  const freshTaskIds = new Set(freshQueue.tasks.map(task => task.id));
  for (const [taskId, review] of latest) {
    if (review.disposition === 'accepted' && !freshTaskIds.has(taskId)) acceptedTaskIds.push(taskId);
  }

  for (const task of freshQueue.tasks) {
    if (!task.id.trim() || seen.has(task.id)) throw new Error('Fresh queue contains empty or duplicate task IDs.');
    seen.add(task.id);
    const review = latest.get(task.id);
    if (!review) {
      tasks.push(task);
      continue;
    }
    reviewByTaskId[task.id] = review.disposition;
    explanations[task.id] = review.detail;
    if (review.disposition === 'accepted') {
      // A fresh prioritizer signal means the gap is still observable despite
      // prior acceptance; keep it visible for another evidence pass.
      tasks.push({
        ...task,
        priority: Math.min(1, task.priority + 0.02),
        explanation: `${task.explanation} A prior review accepted this task, but the fresh coverage snapshot still emits the signal.`,
        signals: unique([...task.signals, 'review_accepted_signal_persists']),
      });
      retryTaskIds.push(task.id);
      reviewByTaskId[task.id] = 'needs_review';
      explanations[task.id] = 'Previously accepted, but the current queue still reports an actionable signal.';
      continue;
    }
    if (review.disposition === 'blocked' || review.disposition === 'skipped') {
      deferredTaskIds.push(task.id);
      continue;
    }
    const retrySignal = review.disposition === 'rejected' ? 'review_rejected_retry'
      : 'review_incomplete_retry';
    const missing = unique(review.missingCriteria);
    tasks.push({
      ...task,
      priority: Math.min(1, task.priority + (review.disposition === 'rejected' ? 0.06 : 0.03)),
      explanation: `${task.explanation} Previous review: ${review.detail}`,
      signals: unique([...task.signals, retrySignal, ...missing.map(value => `missing_${value}`)]),
    });
    retryTaskIds.push(task.id);
  }

  return {
    queue: {
      ...freshQueue,
      id: `${freshQueue.id}:feedback:${reviewHistories.map(history => history.id).join('+') || 'none'}`,
      tasks: tasks.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id)),
    },
    acceptedTaskIds: acceptedTaskIds.sort(),
    retryTaskIds: retryTaskIds.sort(),
    deferredTaskIds: deferredTaskIds.sort(),
    reviewByTaskId,
    explanations,
  };
}
