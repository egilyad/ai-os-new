import { describe, expect, it, vi } from 'vitest';
import type { TopicResearchOperationJournal, TopicResearchOperationRecord, TopicResearchSessionRecord, TopicResearchSessionStore } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpQueue } from './research-follow-up-prioritizer';
import type { ResearchFollowUpPlan } from './research-follow-up-planner';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import type { ResearchFollowUpExecutionDispatcher } from './research-follow-up-execution-dispatcher';
import type { ResearchFollowUpOutcomeCheckpointCoordinator } from './research-follow-up-outcome-checkpoint-coordinator';
import type { ResearchFollowUpReviewCoordinator } from './research-follow-up-review-coordinator';
import { ResearchFollowUpCycleExecutionLifecycle } from './research-follow-up-cycle-execution-lifecycle';

const at = '2026-12-21T19:00:00.000Z';
const queue: ResearchFollowUpQueue = {
  id: 'queue-1', sessionId: 'session-1', sessionRevision: 4, calculatedAt: at,
  tasks: [
    { id: 'task-a', kind: 'fill_coverage_gap', profileNodeId: 'p1', questionIds: ['q1'], contradictionIds: [], sourceIds: [], dimensions: ['evidence'], priority: 0.9, explanation: 'Fill gap', signals: [] },
    { id: 'task-b', kind: 'refresh_stale_sources', profileNodeId: 'p1', questionIds: ['q2'], contradictionIds: [], sourceIds: [], dimensions: ['temporal'], priority: 0.7, explanation: 'Refresh', signals: [] },
  ],
};
const plan: ResearchFollowUpPlan = {
  id: 'plan-1', sessionId: 'session-1', sessionRevision: 4, queueId: 'queue-1', calculatedAt: at,
  waves: [
    { waveIndex: 0, taskIds: ['task-a'], requiresCheckpoint: true, priorityRange: { highest: 0.9, lowest: 0.9 } },
    { waveIndex: 1, taskIds: ['task-b'], requiresCheckpoint: false, priorityRange: { highest: 0.7, lowest: 0.7 } },
  ],
  blocked: [], deferredTaskIds: [],
  dependencies: [{ taskId: 'task-a', dependsOnTaskIds: [] }, { taskId: 'task-b', dependsOnTaskIds: ['task-a'] }],
};
const history: ResearchFollowUpReviewHistory = {
  id: 'review-1', sessionId: 'session-1', sessionRevision: 5, queueId: 'queue-1', reviewedAt: at,
  entries: [{
    id: 'review-1:task-a', taskId: 'task-a', kind: 'fill_coverage_gap', disposition: 'accepted',
    executionStatus: 'completed', acceptedCriteria: ['all_answer_revision_refs_exist'],
    missingCriteria: [], answerRevisionIds: ['answer-1'], sourceIds: ['source-1'],
    resolutionHistoryEntryIds: [], detail: 'Accepted', reviewedAt: at,
  }],
};
const session = { id: 'session-1', revision: 5, cycles: [{ cycleNumber: 2 }], answerRevisions: [], sources: [], resolutionHistory: [] } as unknown as TopicResearchSessionRecord;
function setup(records: readonly TopicResearchOperationRecord[] = [], histories: readonly ResearchFollowUpReviewHistory[] = []) {
  const dispatcher = {
    dispatchWave: vi.fn(async () => ({ sessionId: 'session-1', planId: 'plan-1', waveIndex: 0, items: [] })),
  } as unknown as ResearchFollowUpExecutionDispatcher;
  const checkpoints = { checkpoint: vi.fn(async () => ({ taskId: 'task-a', status: 'checkpointed' })) } as unknown as ResearchFollowUpOutcomeCheckpointCoordinator;
  const reviews = {
    listHistories: vi.fn(async () => histories),
    review: vi.fn(async () => ({ history, acceptedTaskIds: ['task-a'], needsReviewTaskIds: [], rejectedTaskIds: [], blockedTaskIds: [], skippedTaskIds: [] })),
  } as unknown as ResearchFollowUpReviewCoordinator;
  const journal = { listBySession: vi.fn(async () => records) } as unknown as TopicResearchOperationJournal;
  const sessions = { get: vi.fn(async () => session) } as unknown as TopicResearchSessionStore;
  return { lifecycle: new ResearchFollowUpCycleExecutionLifecycle(dispatcher, checkpoints, reviews, journal, sessions), dispatcher, checkpoints, reviews };
}

describe('ResearchFollowUpCycleExecutionLifecycle', () => {
  it('reconstructs accepted and queued task state from journal plus append-only review history', async () => {
    const record: TopicResearchOperationRecord = {
      idempotencyKey: 'trs:follow-up:v1:session-1:c2:pplan-1:ttask-a',
      sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a', requestHash: 'hash',
      status: 'completed', ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      createdAt: at, updatedAt: at, result: { taskId: 'task-a', status: 'completed' },
      resultRef: 'checkpoint:answer-1',
    };
    const { lifecycle } = setup([record], [history]);
    const snapshot = await lifecycle.inspect({ sessionId: 'session-1', queue, plan, updatedAt: at });
    expect(snapshot.tasks.map(task => task.status)).toEqual(['accepted', 'queued']);
    expect(snapshot.tasks[0]?.attempts).toBe(1);
    expect(snapshot.tasks[0]?.retryAssessment.decision).toBe('accepted');
    expect(snapshot.tasks[1]?.retryAssessment.decision).toBe('not_attempted');
    expect(snapshot.status).toBe('waiting');
    expect(snapshot.reviewHistoryIds).toEqual(['review-1']);
  });

  it('marks cycles completed only when all planned work is accepted or explicitly skipped', async () => {
    const accepted = {
      ...history,
      entries: queue.tasks.map(task => ({
        ...history.entries[0]!, id: `review-1:${task.id}`, taskId: task.id,
      })),
    };
    const { lifecycle } = setup([], [accepted]);
    const snapshot = await lifecycle.inspect({ sessionId: 'session-1', queue, plan, updatedAt: at });
    expect(snapshot.status).toBe('completed');
  });

  it('carries prior review decisions across feedback-generated queue IDs', async () => {
    const nextQueue = { ...queue, id: 'queue-1:feedback:review-1', tasks: queue.tasks.map(task => ({
      ...task, signals: [...task.signals, 'review_accepted_signal_persists'],
    })) };
    const nextPlan = { ...plan, id: 'plan-2', queueId: nextQueue.id };
    const record: TopicResearchOperationRecord = {
      idempotencyKey: 'trs:follow-up:v1:session-1:c2:pplan-1:ttask-a',
      sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a', requestHash: 'hash',
      status: 'completed', ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      createdAt: at, updatedAt: at, result: { taskId: 'task-a', status: 'completed' }, resultRef: 'checkpoint:answer-1',
    };
    const { lifecycle } = setup([record], [history]);
    const snapshot = await lifecycle.inspect({ sessionId: 'session-1', queue: nextQueue, plan: nextPlan, updatedAt: at });
    expect(snapshot.tasks[0]?.status).toBe('accepted');
    expect(snapshot.tasks[0]?.retryAssessment.decision).toBe('accepted');
    expect(snapshot.reviewHistoryIds).toEqual(['review-1']);
  });


  it('recovers checkpoint-required results without reviewing before acknowledgement succeeds', async () => {
    const outcome = {
      taskId: 'task-a', status: 'completed' as const,
      answerRevisionIds: ['answer-1'], sourceIds: ['source-1'],
    };
    const pendingRecord: TopicResearchOperationRecord = {
      idempotencyKey: 'trs:follow-up:v1:session-1:c2:pplan-1:ttask-a',
      sessionId: 'session-1', cycleNumber: 2, questionId: 'task-a', requestHash: 'hash',
      status: 'result_ready', ownerId: 'worker', fencingEpoch: 2, attempts: 1,
      createdAt: at, updatedAt: at, result: outcome,
    };
    const { lifecycle, dispatcher, checkpoints, reviews } = setup([pendingRecord]);
    vi.mocked(dispatcher.dispatchWave).mockResolvedValue({
      sessionId: 'session-1', planId: 'plan-1', waveIndex: 0,
      items: [{
        taskId: 'task-a', status: 'result_ready', operationKey: pendingRecord.idempotencyKey,
        ownerId: 'worker', fencingEpoch: 3, outcome,
      }],
    });
    vi.mocked(checkpoints.checkpoint).mockResolvedValue({
      taskId: 'task-a', status: 'acknowledgement_pending',
    });
    const result = await lifecycle.runWave({
      sessionId: 'session-1', ownerId: 'worker-recovery', at, staleBefore: at,
      queue, plan, waveIndex: 0, execute: vi.fn(), project: vi.fn(),
      reviewId: 'review-recovery', reviewedAt: at,
    });
    expect(dispatcher.dispatchWave).toHaveBeenCalledTimes(1);
    expect(checkpoints.checkpoint).toHaveBeenCalledTimes(1);
    expect(reviews.review).not.toHaveBeenCalled();
    expect(result.checkpointResults).toEqual([
      expect.objectContaining({ taskId: 'task-a', status: 'acknowledgement_pending' }),
    ]);
  });

  it('selects the latest operation by absolute time across timezone offsets', async () => {
    const older: TopicResearchOperationRecord = {
      idempotencyKey: 'operation-older', sessionId: 'session-1', cycleNumber: 2,
      questionId: 'task-a', requestHash: 'hash-older', status: 'completed',
      ownerId: 'worker', fencingEpoch: 1, attempts: 1,
      createdAt: '2026-12-21T19:00:00.000Z',
      updatedAt: '2026-12-21T20:00:00.000+02:00',
      result: { taskId: 'task-a', status: 'completed' }, resultRef: 'checkpoint:older',
    };
    const newer: TopicResearchOperationRecord = {
      idempotencyKey: 'operation-newer', sessionId: 'session-1', cycleNumber: 2,
      questionId: 'task-a', requestHash: 'hash-newer', status: 'failed',
      ownerId: 'worker', fencingEpoch: 2, attempts: 1,
      createdAt: '2026-12-21T18:30:00.000Z',
      updatedAt: '2026-12-21T18:30:00.000Z',
      error: 'Latest attempt failed', retryable: true,
    };
    const { lifecycle } = setup([older, newer]);
    const snapshot = await lifecycle.inspect({ sessionId: 'session-1', queue, plan, updatedAt: at });
    expect(snapshot.tasks[0]?.operationKey).toBe('operation-newer');
    expect(snapshot.tasks[0]?.status).toBe('failed');
    expect(snapshot.tasks[0]?.retryAssessment.decision).toBe('retry_eligible');
  });

  it('rejects mismatched plan and queue identities', async () => {
    const { lifecycle } = setup();
    await expect(lifecycle.inspect({
      sessionId: 'session-1', queue, plan: { ...plan, queueId: 'other' }, updatedAt: at,
    })).rejects.toThrow(/identity/);
  });

  it('rejects a plan built from a different queue revision', async () => {
    const { lifecycle } = setup();
    await expect(lifecycle.inspect({
      sessionId: 'session-1', queue, plan: { ...plan, sessionRevision: 3 }, updatedAt: at,
    })).rejects.toThrow(/revision/);
  });

  it('runs only the explicitly requested wave and returns a reconstructed lifecycle snapshot', async () => {
    const { lifecycle, dispatcher } = setup();
    const result = await lifecycle.runWave({
      sessionId: 'session-1', ownerId: 'worker', at, staleBefore: at,
      queue, plan, waveIndex: 1, execute: vi.fn(), project: vi.fn(),
      reviewId: 'review-wave-1', reviewedAt: at,
    });
    expect(dispatcher.dispatchWave).toHaveBeenCalledWith(expect.objectContaining({ waveIndex: 1 }));
    expect(result.snapshot.planId).toBe('plan-1');
  });
});
