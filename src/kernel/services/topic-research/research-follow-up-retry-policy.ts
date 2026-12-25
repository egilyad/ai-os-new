import type { TopicResearchOperationRecord } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpReviewDisposition } from './research-follow-up-review';

export type ResearchFollowUpRetryDecision =
  | 'not_attempted'
  | 'retry_eligible'
  | 'retry_exhausted'
  | 'terminal_failure'
  | 'in_progress'
  | 'checkpoint_required'
  | 'accepted'
  | 'deferred'
  | 'review_required';

export interface ResearchFollowUpRetryAssessment {
  readonly decision: ResearchFollowUpRetryDecision;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly remainingAttempts: number;
  readonly reason: string;
}

/**
 * Pure retry gate. It never schedules or starts work; a later queue/planner
 * cycle must explicitly re-emit an eligible task. Attempts are counted across
 * journal operations for the task within the current research cycle.
 */
export function assessResearchFollowUpRetry(input: {
  readonly records: readonly TopicResearchOperationRecord[];
  readonly reviewDisposition?: ResearchFollowUpReviewDisposition;
  readonly maxAttempts?: number;
}): ResearchFollowUpRetryAssessment {
  const maxAttempts = input.maxAttempts ?? 3;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
    throw new Error('Follow-up maxAttempts must be an integer between 1 and 20.');
  }
  const records = [...input.records].sort((a, b) =>
    Date.parse(a.updatedAt) - Date.parse(b.updatedAt)
    || a.idempotencyKey.localeCompare(b.idempotencyKey));
  const attempts = records.reduce((total, record) => total + record.attempts, 0);
  const remainingAttempts = Math.max(0, maxAttempts - attempts);
  const latest = records.at(-1);

  if (latest?.status === 'failed' && latest.retryable !== true) {
    return { decision: 'terminal_failure', attempts, maxAttempts, remainingAttempts, reason: 'The journal marks the failure as non-retryable or does not explicitly permit retry.' };
  }
  if (input.reviewDisposition === 'accepted') {
    return { decision: 'accepted', attempts, maxAttempts, remainingAttempts, reason: 'The latest review accepted this task.' };
  }
  if (input.reviewDisposition === 'blocked' || input.reviewDisposition === 'skipped') {
    return { decision: 'deferred', attempts, maxAttempts, remainingAttempts, reason: 'The latest review explicitly deferred this task.' };
  }
  if (input.reviewDisposition === 'needs_review') {
    return remainingAttempts > 0
      ? { decision: 'retry_eligible', attempts, maxAttempts, remainingAttempts, reason: 'Evidence review requires another explicit evidence pass.' }
      : { decision: 'retry_exhausted', attempts, maxAttempts, remainingAttempts, reason: 'The retry limit was reached before review requirements were satisfied.' };
  }
  if (input.reviewDisposition === 'rejected') {
    return remainingAttempts > 0
      ? { decision: 'retry_eligible', attempts, maxAttempts, remainingAttempts, reason: 'The rejected result may be retried within the remaining attempt limit.' }
      : { decision: 'retry_exhausted', attempts, maxAttempts, remainingAttempts, reason: 'The rejected result reached the retry limit.' };
  }
  if (!latest) {
    return { decision: 'not_attempted', attempts, maxAttempts, remainingAttempts, reason: 'No operation journal entry exists for this task in the current cycle.' };
  }
  if (latest.status === 'completed') {
    return { decision: 'review_required', attempts, maxAttempts, remainingAttempts, reason: 'Execution is complete but no accepting review is recorded.' };
  }
  if (latest.status === 'running') {
    return { decision: 'in_progress', attempts, maxAttempts, remainingAttempts, reason: 'A worker currently owns this operation.' };
  }
  if (latest.status === 'result_ready') {
    return { decision: 'checkpoint_required', attempts, maxAttempts, remainingAttempts, reason: 'The durable result must be checkpointed and acknowledged before retry evaluation.' };
  }
  return remainingAttempts > 0
    ? { decision: 'retry_eligible', attempts, maxAttempts, remainingAttempts, reason: 'The journal marks the failure retryable and attempts remain.' }
    : { decision: 'retry_exhausted', attempts, maxAttempts, remainingAttempts, reason: 'The retryable failure reached the attempt limit.' };
}
