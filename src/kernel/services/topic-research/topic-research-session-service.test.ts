import { describe, expect, it } from 'vitest';
import type {
  TopicResearchSessionRecord, TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { QuestionNode } from '../../contracts/topic-research-system';
import { TopicResearchSessionService } from './topic-research-session-service';

const now = '2026-12-21T10:00:00.000Z';
const later = '2026-12-21T10:01:00.000Z';

class MemoryStore implements TopicResearchSessionStore {
  value: TopicResearchSessionRecord | null = null;
  async create(session: TopicResearchSessionRecord) {
    if (this.value) throw new Error('already exists');
    this.value = session;
  }
  async get() { return this.value; }
  async list() { return this.value ? [this.value] : []; }
  async saveCheckpoint(session: TopicResearchSessionRecord, expectedRevision: number) {
    if (!this.value || this.value.revision !== expectedRevision) throw new Error('stale write');
    this.value = session;
  }
  async claimForRun() { return null; }
  async recoverRunningSession() { return null; }
  async saveOwned() { return false; }
}

const question = (id: string, overrides: Partial<QuestionNode> = {}): QuestionNode => ({
  id, topicId: 'profile-topic', profileNodeId: 'profile-topic', dimension: 'architecture',
  text: `Question ${id}?`, dependsOn: [], epistemicStatus: 'unresearched',
  executionState: 'pending', disposition: 'none', priority: 0.5, ...overrides,
});

describe('TopicResearchSessionService', () => {
  it('creates a draft session with a real profile root and an empty persisted grid', async () => {
    const store = new MemoryStore();
    const service = new TopicResearchSessionService(store);
    const created = await service.createSession({
      id: 'session-1', gridId: 'grid-1', profileNodeId: 'profile-topic',
      title: 'Research local-first systems', topicTitle: 'Local-first systems', at: now,
    });
    expect(created.status).toBe('draft');
    expect(created.profile.nodes).toEqual([{ id: 'profile-topic', title: 'Local-first systems', tags: ['topic'] }]);
    expect(created.grid.nodes).toEqual([]);
    expect(store.value).toEqual(created);
  });

  it('adds a question and advances the session revision with an explicit timestamp', async () => {
    const store = new MemoryStore();
    const service = new TopicResearchSessionService(store);
    await service.createSession({
      id: 'session-1', gridId: 'grid-1', profileNodeId: 'profile-topic',
      title: 'Research local-first systems', topicTitle: 'Local-first systems', at: now,
    });
    const current = store.value!;
    const updated = await service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: current.revision, at: later,
      grid: { ...current.grid, updatedAt: later, nodes: [question('q1')] },
    });
    expect(updated.status).toBe('ready');
    expect(updated.revision).toBe(2);
    expect(updated.grid.nodes.map((node) => node.id)).toEqual(['q1']);
    expect(updated.grid.dimensions).toContain('architecture');
    expect(store.value).toEqual(updated);
  });

  it('rejects stale edits, malformed dependency graphs and edits while running', async () => {
    const store = new MemoryStore();
    const service = new TopicResearchSessionService(store);
    await service.createSession({
      id: 'session-1', gridId: 'grid-1', profileNodeId: 'profile-topic',
      title: 'Research local-first systems', topicTitle: 'Local-first systems', at: now,
    });
    const current = store.value!;
    const grid = { ...current.grid, updatedAt: later, nodes: [question('q1')] };
    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 99, at: later, grid,
    })).rejects.toThrow(/changed in another tab/);

    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 1, at: later,
      grid: { ...grid, nodes: [
        question('q1', { dependsOn: [{ questionId: 'missing', kind: 'answer_dependency' }] }),
      ] },
    })).rejects.toThrow();

    store.value = { ...current, status: 'running' };
    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 1, at: later, grid,
    })).rejects.toThrow(/cannot be edited/);
  });

  it('protects questions that already have answer history from deletion or rewriting', async () => {
    const store = new MemoryStore();
    const service = new TopicResearchSessionService(store);
    await service.createSession({
      id: 'session-1', gridId: 'grid-1', profileNodeId: 'profile-topic',
      title: 'Research local-first systems', topicTitle: 'Local-first systems', at: now,
    });
    const current = store.value!;
    const answered = question('q1');
    store.value = {
      ...current,
      grid: { ...current.grid, nodes: [answered] },
      answerRevisions: [{
        id: 'answer-1', questionId: 'q1', revision: 1, epistemicStatus: 'complete',
        content: 'Persisted answer', claimIds: [], claimSourceLinks: [], sourceRefIds: [],
        depthLevel: 1, perspectiveTags: [], implementationEvidenceIds: [],
        unresolvedContradictionIds: [], crossCheckRecorded: false, knownUnknowns: [],
        createdAt: now, createdBy: 'test',
      }],
    };
    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 1, at: later,
      grid: { ...store.value.grid, updatedAt: later, nodes: [] },
    })).rejects.toThrow(/answer history/);
    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 1, at: later,
      grid: { ...store.value.grid, updatedAt: later, nodes: [{ ...answered, text: 'Rewritten question?' }] },
    })).rejects.toThrow(/answer history/);
  });
  it('does not allow edits that would mutate an active paused cycle', async () => {
    const store = new MemoryStore();
    const service = new TopicResearchSessionService(store);
    await service.createSession({
      id: 'session-1', gridId: 'grid-1', profileNodeId: 'profile-topic',
      title: 'Research local-first systems', topicTitle: 'Local-first systems', at: now,
    });
    const current = store.value!;
    store.value = {
      ...current,
      status: 'paused',
      cycles: [{ cycleNumber: 1, status: 'running', gridVersion: 1, startedAt: now, updatedAt: now }],
    };
    await expect(service.updateQuestionGrid({
      sessionId: current.id, expectedRevision: 1, at: later,
      grid: { ...current.grid, updatedAt: later, nodes: [question('q1')] },
    })).rejects.toThrow(/research cycle is running/);
  });

});
