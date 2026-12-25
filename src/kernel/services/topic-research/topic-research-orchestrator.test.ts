import { describe, expect, it, vi } from 'vitest';
import type {
  TopicResearchOperationAcquireResult, TopicResearchOperationJournal,
  TopicResearchOperationRecord, TopicResearchSessionRecord, TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import { TopicResearchOrchestrator } from './topic-research-orchestrator';

const now = '2026-12-21T10:00:00.000Z';
function fixture(): TopicResearchSessionRecord {
  return {
    id: 'session-1', title: 'Orchestration test', status: 'ready',
    profile: { version: 1, nodes: [{ id: 'p1', title: 'Architecture', tags: [] }], createdAt: now, updatedAt: now },
    grid: {
      id: 'grid-1', topicTitle: 'Orchestration test',
      nodes: [{
        id: 'q1', topicId: 't1', profileNodeId: 'p1', dimension: 'architecture',
        text: 'How does it work?', dependsOn: [], epistemicStatus: 'unresearched',
        executionState: 'pending', disposition: 'none', priority: 0.5,
      }],
      dimensions: ['architecture'], createdAt: now, updatedAt: now,
    },
    answerRevisions: [], sources: [], coverageSnapshots: [], cycles: [],
    revision: 1, createdAt: now, updatedAt: now,
  };
}

class MemorySessionStore implements TopicResearchSessionStore {
  value = fixture();
  async create(session: TopicResearchSessionRecord) { this.value = session; }
  async get() { return this.value; }
  async list() { return [this.value]; }
  async saveCheckpoint(session: TopicResearchSessionRecord) { this.value = session; }
  async claimForRun(_id: string, at: string, owner: string) {
    this.value = {
      ...this.value, status: 'running',
      runLease: { ownerId: owner, fencingEpoch: 1, acquiredAt: at },
      revision: this.value.revision + 1, updatedAt: at,
    };
    return this.value;
  }
  async recoverRunningSession(_id: string, expectedEpoch: number, at: string, owner: string) {
    if (this.value.status !== 'running' || this.value.runLease?.fencingEpoch !== expectedEpoch) return null;
    this.value = { ...this.value, runLease: { ownerId: owner, fencingEpoch: expectedEpoch + 1, acquiredAt: at },
      revision: this.value.revision + 1, updatedAt: at };
    return this.value;
  }
  async saveOwned(session: TopicResearchSessionRecord, owner: string, epoch: number) {
    if (this.value.runLease?.ownerId !== owner || this.value.runLease.fencingEpoch !== epoch) return false;
    this.value = session;
    return true;
  }
}
class MemoryJournal implements TopicResearchOperationJournal {
  records = new Map<string, TopicResearchOperationRecord>();
  async acquire<TResult>(input: {
    idempotencyKey: string; sessionId: string; cycleNumber: number; questionId: string;
    requestHash: string; ownerId: string; at: string; staleBefore: string;
  }): Promise<TopicResearchOperationAcquireResult<TResult>> {
    const old = this.records.get(input.idempotencyKey);
    if (old?.status === 'completed') return { kind: 'completed', record: old as TopicResearchOperationRecord<TResult> };
    if (old?.status === 'result_ready') {
      const reclaimed = { ...old, ownerId: input.ownerId, fencingEpoch: old.fencingEpoch + 1 } as TopicResearchOperationRecord<TResult>;
      this.records.set(input.idempotencyKey, reclaimed);
      return { kind: 'result_ready', record: reclaimed };
    }
    const record: TopicResearchOperationRecord<TResult> = {
      idempotencyKey: input.idempotencyKey, sessionId: input.sessionId,
      cycleNumber: input.cycleNumber, questionId: input.questionId, requestHash: input.requestHash,
      status: 'running', ownerId: input.ownerId, fencingEpoch: 1, attempts: 1,
      createdAt: input.at, updatedAt: input.at,
    };
    this.records.set(input.idempotencyKey, record);
    return { kind: 'acquired', record };
  }
  async saveResult(key: string, owner: string, epoch: number, result: unknown, at: string) {
    const old = this.records.get(key)!;
    if (old.ownerId !== owner || old.fencingEpoch !== epoch) return false;
    this.records.set(key, { ...old, status: 'result_ready', result, updatedAt: at });
    return true;
  }
  async complete(key: string, owner: string, epoch: number, resultRef: string, at: string) {
    const old = this.records.get(key)!;
    if (old.ownerId !== owner || old.fencingEpoch !== epoch) return false;
    this.records.set(key, { ...old, status: 'completed', resultRef, updatedAt: at });
    return true;
  }
  async fail() { return true; }
  seed(record: TopicResearchOperationRecord) { this.records.set(record.idempotencyKey, record); }
  async listBySession(sessionId: string) {
    return [...this.records.values()].filter((record) => record.sessionId === sessionId);
  }
}

describe('TopicResearchOrchestrator', () => {
  it('runs a question, checkpoints its answer, and produces a coverage snapshot', async () => {
    const sessions = new MemorySessionStore();
    const journal = new MemoryJournal();
    const execute = vi.fn(async () => ({
      answer: {
        epistemicStatus: 'complete' as const, content: 'The architecture is local-first.',
        claimIds: [], claimSourceLinks: [], sourceRefIds: [], depthLevel: 2 as const,
        perspectiveTags: ['architecture'], implementationEvidenceIds: [],
        unresolvedContradictionIds: [], crossCheckRecorded: false, knownUnknowns: [],
      },
      sources: [],
    }));
    const orchestrator = new TopicResearchOrchestrator(sessions, journal, { execute }, { freshnessWindowDays: 365 });
    const result = await orchestrator.runCycle({
      sessionId: 'session-1', ownerId: 'worker-1', startedAt: now,
      staleBefore: '2026-12-21T09:00:00.000Z',
    });
    expect(result.status).toBe('completed');
    expect(result.processedQuestionIds).toEqual(['q1']);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.session?.answerRevisions).toHaveLength(1);
    expect(result.session?.coverageSnapshots).toHaveLength(1);
    expect(result.session?.cycles.at(-1)?.status).toBe('completed');
    expect([...journal.records.values()][0]?.status).toBe('completed');
  });

  it('keeps shallow answers open for another cycle instead of marking the session complete', async () => {
    const sessions = new MemorySessionStore();
    const journal = new MemoryJournal();
    const execute = vi.fn(async () => ({
      answer: {
        epistemicStatus: 'answered_shallow' as const, content: 'Initial shallow answer.',
        claimIds: [], claimSourceLinks: [], sourceRefIds: [], depthLevel: 1 as const,
        perspectiveTags: [], implementationEvidenceIds: [],
        unresolvedContradictionIds: [], crossCheckRecorded: false, knownUnknowns: ['Needs deeper validation'],
      },
      sources: [],
    }));
    const orchestrator = new TopicResearchOrchestrator(sessions, journal, { execute }, { freshnessWindowDays: 365 });
    const result = await orchestrator.runCycle({
      sessionId: 'session-1', ownerId: 'worker-1', startedAt: now,
      staleBefore: '2026-12-21T09:00:00.000Z',
    });
    expect(result.status).toBe('paused');
    expect(result.session?.status).toBe('paused');
    expect(result.session?.grid.nodes[0]?.epistemicStatus).toBe('answered_shallow');
  });

  it('replays a durable result after restart without calling the executor twice', async () => {
    const sessions = new MemorySessionStore();
    sessions.value = {
      ...sessions.value, status: 'running',
      runLease: { ownerId: 'old-worker', fencingEpoch: 1, acquiredAt: now },
      grid: { ...sessions.value.grid, nodes: sessions.value.grid.nodes.map((node) => ({
        ...node, executionState: 'running' as const,
      })) },
      cycles: [{ cycleNumber: 1, status: 'running', gridVersion: 1, startedAt: now, updatedAt: now }],
    };
    const journal = new MemoryJournal();
    const key = 'trs:v1:session-1:c1:ggrid-1:qq1';
    const durableResult = {
      answer: {
        epistemicStatus: 'complete' as const, content: 'Recovered answer.',
        claimIds: [], claimSourceLinks: [], sourceRefIds: [], depthLevel: 2 as const,
        perspectiveTags: ['architecture'], implementationEvidenceIds: [],
        unresolvedContradictionIds: [], crossCheckRecorded: false, knownUnknowns: [],
      },
      sources: [],
    };
    journal.seed({
      idempotencyKey: key, sessionId: 'session-1', cycleNumber: 1, questionId: 'q1',
      requestHash: 'persisted-request', status: 'result_ready', ownerId: 'old-worker',
      fencingEpoch: 1, attempts: 1, createdAt: now, updatedAt: now, result: durableResult,
    });
    const execute = vi.fn(async () => { throw new Error('executor must not run on replay'); });
    const orchestrator = new TopicResearchOrchestrator(sessions, journal, { execute }, { freshnessWindowDays: 365 });
    const result = await orchestrator.runCycle({
      sessionId: 'session-1', ownerId: 'new-worker',
      startedAt: '2026-12-21T10:10:00.000Z', staleBefore: '2026-12-21T10:05:00.000Z',
    });
    expect(result.status).toBe('completed');
    expect(execute).not.toHaveBeenCalled();
    expect(result.session?.answerRevisions[0]?.content).toBe('Recovered answer.');
    expect(result.session?.runLease?.fencingEpoch).toBe(2);
  });

});
