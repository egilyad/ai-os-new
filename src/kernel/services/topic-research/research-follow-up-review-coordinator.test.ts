import { describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord, TopicResearchSessionStore } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPersistence } from '../../contracts/topic-research-follow-up-persistence';
import type { ResearchFollowUpQueue } from './research-follow-up-prioritizer';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import { ResearchFollowUpReviewCoordinator } from './research-follow-up-review-coordinator';

const at = '2026-12-21T18:00:00.000Z';
const session = {
  id: 'session-1', title: 'Follow-up', status: 'paused', revision: 5,
  profile: { version: 1, nodes: [], createdAt: at, updatedAt: at },
  grid: { id: 'grid-1', topicTitle: 'Topic', nodes: [], dimensions: [], createdAt: at, updatedAt: at },
  answerRevisions: [{
    id: 'answer-1', questionId: 'question-1', revision: 1, epistemicStatus: 'answered_unverified',
    content: 'Provisional claim', claimIds: ['claim-1'],
    claimSourceLinks: [{ claimId: 'claim-1', sourceRefId: 'source-1' }],
    sourceRefIds: ['source-1'], depthLevel: 0, perspectiveTags: [],
    implementationEvidenceIds: [], unresolvedContradictionIds: [], crossCheckRecorded: false,
    knownUnknowns: [], createdAt: at, createdBy: 'follow-up',
  }],
  sources: [{
    id: 'source-1', uri: 'https://example.test/source', title: 'Source',
    originClusterId: 'origin-1', retrievedAt: at,
  }],
  coverageSnapshots: [], resolutionHistory: [], cycles: [], createdAt: at, updatedAt: at,
} as unknown as TopicResearchSessionRecord;
const queue: ResearchFollowUpQueue = {
  id: 'queue-1', sessionId: 'session-1', sessionRevision: 4, calculatedAt: '2026-12-21T17:00:00.000Z',
  tasks: [{
    id: 'task-1', kind: 'fill_coverage_gap', profileNodeId: 'profile-1',
    questionIds: ['question-1'], contradictionIds: [], sourceIds: [],
    dimensions: ['evidence'], priority: 0.8, explanation: 'Fill evidence gap', signals: [],
  }],
};
function setup() {
  let histories: ResearchFollowUpReviewHistory[] = [];
  const sessions = { get: vi.fn(async () => session) } as unknown as TopicResearchSessionStore;
  const persistence: ResearchFollowUpPersistence = {
    appendReviewHistory: vi.fn(async history => { histories = [...histories, history]; }),
    listReviewHistories: vi.fn(async () => histories),
    appendCycle: vi.fn(),
    listCycles: vi.fn(async () => []),
    appendFinalization: vi.fn(),
    listFinalizations: vi.fn(async () => []),
  };
  return { coordinator: new ResearchFollowUpReviewCoordinator(sessions, persistence), persistence };
}

describe('ResearchFollowUpReviewCoordinator', () => {
  it('reviews checkpointed evidence against the newer session revision and appends history', async () => {
    const { coordinator, persistence } = setup();
    const result = await coordinator.review({
      sessionId: 'session-1', queue, reviewedAt: at, reviewId: 'review-1',
      outcomes: [{ taskId: 'task-1', status: 'completed', answerRevisionIds: ['answer-1'], sourceIds: ['source-1'] }],
    });
    expect(result.acceptedTaskIds).toEqual(['task-1']);
    expect(result.history.sessionRevision).toBe(5);
    expect(result.history.queueId).toBe('queue-1');
    expect(persistence.appendReviewHistory).toHaveBeenCalledTimes(1);
  });

  it('does not review completed outcomes until their references exist in the session', async () => {
    const { coordinator, persistence } = setup();
    await expect(coordinator.review({
      sessionId: 'session-1', queue, reviewedAt: at, reviewId: 'review-no-checkpoint',
      outcomes: [{ taskId: 'task-1', status: 'completed' }],
    })).rejects.toThrow(/has not been checkpointed/);
    expect(persistence.appendReviewHistory).not.toHaveBeenCalled();
  });

  it('rejects references that were not durably projected into the session', async () => {
    const { coordinator } = setup();
    await expect(coordinator.review({
      sessionId: 'session-1', queue, reviewedAt: at, reviewId: 'review-missing-ref',
      outcomes: [{ taskId: 'task-1', status: 'completed', answerRevisionIds: ['missing'], sourceIds: ['source-1'] }],
    })).rejects.toThrow(/not checkpointed/);
  });

  it('returns an existing identical review without appending a duplicate', async () => {
    const { coordinator, persistence } = setup();
    const input = {
      sessionId: 'session-1', queue, reviewedAt: at, reviewId: 'review-idempotent',
      outcomes: [{ taskId: 'task-1', status: 'completed' as const, answerRevisionIds: ['answer-1'], sourceIds: ['source-1'] }],
    };
    const first = await coordinator.review(input);
    const second = await coordinator.review(input);
    expect(second.history).toEqual(first.history);
    expect(persistence.appendReviewHistory).toHaveBeenCalledTimes(1);
  });

  it('rejects a queue from a future session revision', async () => {
    const { coordinator } = setup();
    await expect(coordinator.review({
      sessionId: 'session-1', queue: { ...queue, sessionRevision: 6 },
      reviewedAt: at, reviewId: 'review-future', outcomes: [],
    })).rejects.toThrow(/future session revision/);
  });
});
