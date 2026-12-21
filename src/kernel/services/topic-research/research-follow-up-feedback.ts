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
  if (!freshQueue.sessionId.trim() || !freshQueue.id.trim()
      || !Number.isInteger(freshQueue.sessionRevision) || freshQueue.sessionRevision < 0) {
    throw new Error('Feedback requires a valid fresh queue.');
  }
  const latest = new Map<string, ResearchFollowUpReviewEntry>();
  const historyIds = new Set<string>();
  for (const history of reviewHistories) {
    if (historyIds.has(history.id)) throw new Error(`Duplicate review history ID: ${history.id}.`);
    historyIds.add(history.id);
    if (history.sessionId !== freshQueue.sessionId || history.sessionRevision > freshQueue.sessionRevision) {
      throw new Error('Review history belongs to another session or a future session revision.');
    }
    if (!Number.isFinite(Date.parse(history.reviewedAt))) throw new Error('Review history has an invalid timestamp.');
    for (const entry of history.entries) latest.set(entry.taskId, entry);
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
