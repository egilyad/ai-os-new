import { describe, expect, it } from 'vitest';
import type { TopicResearchOperationRecord } from '../../contracts/topic-research-persistence';
import { assessResearchFollowUpRetry } from './research-follow-up-retry-policy';

const at = '2026-12-21T19:30:00.000Z';
function record(input: Partial<TopicResearchOperationRecord> = {}): TopicResearchOperationRecord {
  return {
    idempotencyKey: 'op-1', sessionId: 'session-1', cycleNumber: 2, questionId: 'task-1',
    requestHash: 'hash', status: 'failed', ownerId: 'worker', fencingEpoch: 1,
    attempts: 1, createdAt: at, updatedAt: at, error: 'temporary', retryable: true,
    ...input,
  };
}

describe('assessResearchFollowUpRetry', () => {
  it('allows retryable failures only while attempts remain', () => {
    expect(assessResearchFollowUpRetry({ records: [record()], maxAttempts: 3 }).decision).toBe('retry_eligible');
    expect(assessResearchFollowUpRetry({ records: [record({ attempts: 3 })], maxAttempts: 3 }).decision).toBe('retry_exhausted');
  });

  it('treats non-retryable or unspecified failures as terminal', () => {
    expect(assessResearchFollowUpRetry({ records: [record({ retryable: false })] }).decision).toBe('terminal_failure');
    expect(assessResearchFollowUpRetry({ records: [record({ retryable: undefined })] }).decision).toBe('terminal_failure');
  });

  it('never overrides a non-retryable journal failure with a rejected review', () => {
    expect(assessResearchFollowUpRetry({
      records: [record({ retryable: false })], reviewDisposition: 'rejected',
    }).decision).toBe('terminal_failure');
  });

  it('requires checkpointing and review before retrying durable or completed results', () => {
    expect(assessResearchFollowUpRetry({ records: [record({ status: 'result_ready' })] }).decision).toBe('checkpoint_required');
    expect(assessResearchFollowUpRetry({ records: [record({ status: 'completed' })] }).decision).toBe('review_required');
  });

  it('does not retry accepted, deferred, or currently running work', () => {
    expect(assessResearchFollowUpRetry({ records: [record()], reviewDisposition: 'accepted' }).decision).toBe('accepted');
    expect(assessResearchFollowUpRetry({ records: [record()], reviewDisposition: 'blocked' }).decision).toBe('deferred');
    expect(assessResearchFollowUpRetry({ records: [record({ status: 'running' })] }).decision).toBe('in_progress');
  });

  it('allows another evidence pass for needs-review outcomes, subject to the limit', () => {
    expect(assessResearchFollowUpRetry({ records: [record()], reviewDisposition: 'needs_review' }).decision).toBe('retry_eligible');
    expect(assessResearchFollowUpRetry({ records: [record({ attempts: 3 })], reviewDisposition: 'needs_review' }).decision).toBe('retry_exhausted');
  });

  it('rejects invalid retry limits', () => {
    expect(() => assessResearchFollowUpRetry({ records: [], maxAttempts: 0 })).toThrow(/maxAttempts/);
  });
});
