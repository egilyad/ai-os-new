import { describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord, TopicResearchSessionStore, TopicAnswerRevision, TopicSourceReference } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpDispatchItem, ResearchFollowUpExecutionDispatcher } from './research-follow-up-execution-dispatcher';
import type { ResearchFollowUpExecutionOutcome } from './research-follow-up-review';
import { ResearchFollowUpOutcomeCheckpointCoordinator } from './research-follow-up-outcome-checkpoint-coordinator';

const at = '2026-12-21T14:00:00.000Z';
const base = {
  id: 'session-1', title: 'Checkpoint', status: 'paused', revision: 4,
  profile: { version: 1, nodes: [], createdAt: at, updatedAt: at },
  grid: { id: 'grid-1', topicTitle: 'Topic', nodes: [], dimensions: [], createdAt: at, updatedAt: at },
  answerRevisions: [], sources: [], coverageSnapshots: [], resolutionHistory: [],
  cycles: [], createdAt: at, updatedAt: at,
} as unknown as TopicResearchSessionRecord;
const outcome: ResearchFollowUpExecutionOutcome = {
  taskId: 'task-1', status: 'completed', answerRevisionIds: ['answer-1'], sourceIds: ['source-1'],
};
const item: ResearchFollowUpDispatchItem = {
  taskId: 'task-1', status: 'result_ready', operationKey: 'operation-1',
  ownerId: 'worker-1', fencingEpoch: 2, outcome,
};
const answer = {
  id: 'answer-1', questionId: 'question-1', revision: 1, epistemicStatus: 'answered_unverified',
  content: 'Provisional answer', claimIds: [], claimSourceLinks: [], sourceRefIds: ['source-1'],
  depthLevel: 0, perspectiveTags: [], implementationEvidenceIds: [], unresolvedContradictionIds: [],
  crossCheckRecorded: false, knownUnknowns: [], createdAt: at, createdBy: 'follow-up',
} as unknown as TopicAnswerRevision;
const source = {
  id: 'source-1', uri: 'https://example.test/source', title: 'Source', retrievedAt: at,
} as TopicSourceReference;

function setup(current: TopicResearchSessionRecord = base) {
  let saved = current;
  const sessions: TopicResearchSessionStore = {
    create: vi.fn(async () => undefined), get: vi.fn(async () => saved), list: vi.fn(async () => [saved]),
    saveCheckpoint: vi.fn(async (next, expected) => {
      expect(expected).toBe(saved.revision);
      saved = next;
    }),
    claimForRun: vi.fn(async () => null), recoverRunningSession: vi.fn(async () => null),
    saveOwned: vi.fn(async () => false),
  };
  const dispatcher = { acknowledge: vi.fn(async () => true) } as unknown as Pick<ResearchFollowUpExecutionDispatcher, 'acknowledge'>;
  const coordinator = new ResearchFollowUpOutcomeCheckpointCoordinator(sessions, dispatcher);
  const project = (session: TopicResearchSessionRecord) => ({
    ...session, answerRevisions: [...session.answerRevisions, answer],
    sources: [...session.sources, source], revision: session.revision + 1, updatedAt: at,
  });
  return { coordinator, sessions, dispatcher, project, getSaved: () => saved };
}

describe('ResearchFollowUpOutcomeCheckpointCoordinator', () => {
  it('persists append-only evidence before acknowledging the journal operation', async () => {
    const { coordinator, sessions, dispatcher, project, getSaved } = setup();
    const result = await coordinator.checkpoint({ sessionId: 'session-1', item, at, project });
    expect(result.status).toBe('checkpointed');
    expect(getSaved().revision).toBe(5);
    expect(getSaved().answerRevisions.map(row => row.id)).toEqual(['answer-1']);
    expect(getSaved().sources.map(row => row.id)).toEqual(['source-1']);
    expect(sessions.saveCheckpoint).toHaveBeenCalledTimes(1);
    expect(dispatcher.acknowledge).toHaveBeenCalledTimes(1);
    expect(dispatcher.acknowledge).toHaveBeenCalledWith(expect.objectContaining({
      operationKey: 'operation-1', ownerId: 'worker-1', fencingEpoch: 2,
    }));
  });

  it('does not duplicate projection when a saved checkpoint is retried after a lost acknowledgement', async () => {
    const initial = {
      ...base, answerRevisions: [answer], sources: [source], revision: 5, updatedAt: at,
    } as TopicResearchSessionRecord;
    const { coordinator, sessions, dispatcher } = setup(initial);
    const result = await coordinator.checkpoint({ sessionId: 'session-1', item, at, project: vi.fn() });
    expect(result.status).toBe('already_checkpointed');
    expect(sessions.saveCheckpoint).not.toHaveBeenCalled();
    expect(dispatcher.acknowledge).toHaveBeenCalledTimes(1);
  });

  it('reports acknowledgement pending while retaining the durable checkpoint', async () => {
    const { coordinator, dispatcher, project, getSaved } = setup();
    vi.mocked(dispatcher.acknowledge).mockResolvedValue(false);
    const result = await coordinator.checkpoint({ sessionId: 'session-1', item, at, project });
    expect(result.status).toBe('acknowledgement_pending');
    expect(getSaved().revision).toBe(5);
  });

  it('rejects projections that rewrite prior evidence or the Question Grid', async () => {
    const { coordinator, sessions } = setup();
    await expect(coordinator.checkpoint({
      sessionId: 'session-1', item, at,
      project: session => ({
        ...session, grid: { ...session.grid, topicTitle: 'Rewritten' },
        answerRevisions: [answer], sources: [source], revision: session.revision + 1, updatedAt: at,
      }),
    })).rejects.toThrow(/cannot rewrite/);
    expect(sessions.saveCheckpoint).not.toHaveBeenCalled();
  });

  it('does not checkpoint non-result-ready dispatch states', async () => {
    const { coordinator, sessions, dispatcher } = setup();
    const result = await coordinator.checkpoint({
      sessionId: 'session-1',
      item: { ...item, status: 'busy' },
      at, project: vi.fn(),
    });
    expect(result.status).toBe('not_checkpointable');
    expect(sessions.saveCheckpoint).not.toHaveBeenCalled();
    expect(dispatcher.acknowledge).not.toHaveBeenCalled();
  });
});
