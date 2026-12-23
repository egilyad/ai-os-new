import { describe, expect, it } from 'vitest';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import { applyResearchFollowUpFeedback } from './research-follow-up-feedback';

const task = (id: string, priority = 0.5): ResearchFollowUpTask => ({
  id, kind: 'fill_coverage_gap', profileNodeId: 'p1', questionIds: ['q1'],
  contradictionIds: [], sourceIds: [], dimensions: ['evidence'], priority,
  explanation: `Task ${id}`, signals: [],
});
const queue: ResearchFollowUpQueue = {
  id: 'queue-r2', sessionId: 's1', sessionRevision: 6, calculatedAt: '2026-12-21T06:00:00Z',
  tasks: [task('accepted'), task('retry', 0.6), task('failed'), task('blocked'), task('skipped'), task('new')],
};
const history = (id: string, entries: ResearchFollowUpReviewHistory['entries']): ResearchFollowUpReviewHistory => ({
  id, sessionId: 's1', sessionRevision: 5, queueId: 'queue-r1',
  reviewedAt: '2026-12-21T05:00:00Z', entries,
});
const entry = (
  taskId: string, disposition: ResearchFollowUpReviewHistory['entries'][number]['disposition'],
  detail = `Review ${taskId}`, missingCriteria: readonly string[] = [],
): ResearchFollowUpReviewHistory['entries'][number] => ({
  id: `review:${taskId}`, taskId, kind: 'fill_coverage_gap', disposition,
  executionStatus: disposition === 'accepted' ? 'completed'
    : disposition === 'rejected' ? 'failed'
      : disposition === 'blocked' ? 'blocked'
        : disposition === 'skipped' ? 'skipped' : 'partial',
  acceptedCriteria: [], missingCriteria, answerRevisionIds: [], sourceIds: [],
  resolutionHistoryEntryIds: [], detail, reviewedAt: '2026-12-21T05:00:00Z',
});

describe('research follow-up feedback', () => {
  it('suppresses accepted work, retries incomplete/rejected work and defers blocked/skipped work', () => {
    const result = applyResearchFollowUpFeedback({
      freshQueue: { ...queue, tasks: queue.tasks.filter(item => item.id !== 'accepted') },
      reviewHistories: [history('h1', [
        entry('accepted', 'accepted'),
        entry('retry', 'needs_review', 'Missing source linkage', ['claim_source_link']),
        entry('failed', 'rejected'),
        entry('blocked', 'blocked'),
        entry('skipped', 'skipped'),
      ])],
    });
    expect(result.acceptedTaskIds).toEqual(['accepted']);
    expect(result.retryTaskIds).toEqual(['failed', 'retry']);
    expect(result.deferredTaskIds).toEqual(['blocked', 'skipped']);
    expect(result.queue.tasks.map(item => item.id)).toEqual(['retry', 'failed', 'new']);
    expect(result.queue.tasks.find(item => item.id === 'retry')?.signals).toContain('missing_claim_source_link');
    expect(result.queue.tasks.find(item => item.id === 'failed')?.signals).toContain('review_rejected_retry');
    expect(result.queue.id).toContain('feedback:h1');
  });

  it('does not suppress previously accepted work when the fresh queue still reports the same signal', () => {
    const result = applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [history('accepted-before', [entry('accepted', 'accepted')])],
    });
    expect(result.acceptedTaskIds).toEqual([]);
    expect(result.retryTaskIds).toEqual(['accepted']);
    expect(result.queue.tasks.find(item => item.id === 'accepted')?.signals).toContain('review_accepted_signal_persists');
  });

  it('uses append order across review batches so a later reopen/needs-review can re-enter the queue', () => {
    const result = applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [
        history('h1', [entry('accepted', 'accepted')]),
        { ...history('h2', [{ ...entry('accepted', 'needs_review', 'New evidence invalidated prior acceptance'), id: 'review:accepted:reopened' }]), reviewedAt: '2026-12-21T06:01:00Z' },
      ],
    });
    expect(result.acceptedTaskIds).toEqual([]);
    expect(result.retryTaskIds).toEqual(['accepted']);
  });

  it('rejects foreign/future history, duplicate history IDs and duplicate queue tasks', () => {
    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [{ ...history('foreign', []), sessionId: 'other' }],
    })).toThrow(/another session/);
    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [{ ...history('future', []), sessionRevision: 7 }],
    })).toThrow(/future session revision/);
    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue, reviewHistories: [history('same', []), history('same', [])],
    })).toThrow(/Duplicate review history ID/);
    expect(() => applyResearchFollowUpFeedback({
      freshQueue: { ...queue, tasks: [task('dup'), task('dup')] }, reviewHistories: [],
    })).toThrow(/invalid task or duplicate task ID/);
  });

  it('rejects malformed persisted review entries and unsafe revisions before projection', () => {
    const valid = entry('retry', 'needs_review');
    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [history('bad-entry', [{ ...valid, disposition: 'unknown' } as never])],
    })).toThrow(/invalid or duplicate entry/);

    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [history('duplicate-entries', [valid, valid])],
    })).toThrow(/invalid or duplicate entry/);

    expect(() => applyResearchFollowUpFeedback({
      freshQueue: queue,
      reviewHistories: [{ ...history('unsafe-revision', []), sessionRevision: Number.MAX_SAFE_INTEGER + 1 }],
    })).toThrow(/Review history is malformed/);

    expect(() => applyResearchFollowUpFeedback({
      freshQueue: { ...queue, sessionRevision: Number.MAX_SAFE_INTEGER + 1 },
      reviewHistories: [],
    })).toThrow(/valid fresh queue/);
  });

  it('does not mutate the input queue or review history', () => {
    const histories = [history('h1', [entry('retry', 'needs_review')])];
    const beforeQueue = JSON.stringify(queue);
    const beforeHistory = JSON.stringify(histories);
    applyResearchFollowUpFeedback({ freshQueue: queue, reviewHistories: histories });
    expect(JSON.stringify(queue)).toBe(beforeQueue);
    expect(JSON.stringify(histories)).toBe(beforeHistory);
  });
});
