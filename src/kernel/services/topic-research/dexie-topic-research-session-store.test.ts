import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import { DexieTopicResearchSessionStore } from './dexie-topic-research-session-store';

const mocks = vi.hoisted(() => {
  const rows = new Map<string, { id: string; value: unknown; createdAt?: number; version?: number }>();
  const get = vi.fn(async (id: string) => rows.get(id));
  const add = vi.fn(async (row: { id: string; value: unknown; createdAt?: number; version?: number }) => {
    if (rows.has(row.id)) throw new Error('ConstraintError');
    rows.set(row.id, row);
  });
  const put = vi.fn(async (row: { id: string; value: unknown; createdAt?: number; version?: number }) => {
    rows.set(row.id, row);
  });
  const toArray = vi.fn(async () => [...rows.values()]);
  const startsWith = vi.fn(() => ({ toArray }));
  const where = vi.fn(() => ({ startsWith }));
  const transaction = vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<unknown>) => callback());
  return { rows, get, add, put, toArray, startsWith, where, transaction };
});

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: {
      get: mocks.get, add: mocks.add, put: mocks.put, where: mocks.where,
    },
    transaction: mocks.transaction,
  }),
}));

const now = '2026-12-21T10:00:00.000Z';
const session = (): TopicResearchSessionRecord => ({
  id: 'trs-1',
  title: 'Research local-first systems',
  status: 'ready',
  profile: {
    version: 1,
    nodes: [{ id: 'architecture', title: 'Architecture', tags: [] }],
    createdAt: now, updatedAt: now,
  },
  grid: {
    id: 'grid-1', topicTitle: 'Local-first systems', nodes: [{
      id: 'q1', topicId: 'topic-1', dimension: 'architecture', text: 'How is persistence handled?',
      dependsOn: [], epistemicStatus: 'unresearched', executionState: 'pending',
      disposition: 'none', priority: 0.5,
    }], dimensions: ['architecture'], createdAt: now, updatedAt: now,
  },
  answerRevisions: [],
  sources: [],
  coverageSnapshots: [],
  cycles: [],
  revision: 1,
  createdAt: now,
  updatedAt: now,
});

describe('DexieTopicResearchSessionStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows.clear();
  });

  it('creates and reads a validated session in the shared keyValue table', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    await store.create(value);
    await expect(store.get(value.id)).resolves.toEqual(value);
    expect(mocks.transaction).toHaveBeenCalledWith('rw', expect.anything(), expect.any(Function));
    expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({
      id: 'topic-research:session:trs-1', value, version: 1,
    }));
  });

  it('round-trips exact quotes, provisional verifications, and contradiction records', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    const source = {
      id: 'source-1', uri: 'https://example.test/source', title: 'Primary source',
      retrievedAt: now,
    };
    const answer = {
      id: 'answer-r1', questionId: 'q1', revision: 1, epistemicStatus: 'answered_unverified' as const,
      content: 'A provisional answer.', claimIds: ['claim-1'],
      claimSourceLinks: [{ claimId: 'claim-1', sourceRefId: 'source-1' }],
      sourceRefIds: ['source-1'],
      quoteEvidence: [{
        claimId: 'claim-1', sourceRefId: 'source-1', quote: 'Exact passage',
        status: 'exact_match' as const, start: 4, end: 18,
        uri: source.uri, retrievedAt: now,
      }],
      evidenceVerifications: [{
        claimId: 'claim-1', status: 'conflicting' as const,
        assessments: [
          { claimId: 'claim-1', sourceRefId: 'source-1', start: 4, end: 18,
            relation: 'supports' as const, rationale: 'The passage supports the claim.' },
          { claimId: 'claim-1', sourceRefId: 'source-1', start: 20, end: 31,
            relation: 'contradicts' as const, rationale: 'A second passage conflicts.' },
        ],
      }],
      contradictions: [{
        id: 'conflict:claim-1', claimId: 'claim-1', status: 'open' as const,
        supporting: [{ sourceRefId: 'source-1', start: 4, end: 18 }],
        opposing: [{ sourceRefId: 'source-1', start: 20, end: 31 }],
        followUpQuestion: 'Which evidence resolves the conflict?',
      }],
      depthLevel: 1 as const, perspectiveTags: [], implementationEvidenceIds: [],
      unresolvedContradictionIds: ['conflict:claim-1'], crossCheckRecorded: false,
      knownUnknowns: [], createdAt: now, createdBy: 'researcher',
    };
    const persisted = { ...value, sources: [source], answerRevisions: [answer] };
    await store.create(persisted);
    await expect(store.get(value.id)).resolves.toEqual(persisted);
  });

  it('rejects duplicate sessions and corrupted or mismatched stored records', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    await store.create(value);
    await expect(store.create(value)).rejects.toThrow(/already exists|ConstraintError/);

    mocks.rows.set('topic-research:session:bad', {
      id: 'topic-research:session:bad', value: { ...value, id: 'different-id' },
    });
    await expect(store.get('bad')).rejects.toThrow(/corrupted or incompatible/);
  });

  it('uses revision compare-and-swap and keeps answer/source/coverage/cycle histories append-only', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    await store.create(value);
    const next = { ...value, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z' };
    await store.saveCheckpoint(next, 1);
    await expect(store.saveCheckpoint({ ...next, revision: 3 }, 1)).rejects.toThrow(/changed in another tab/);

    const changedHistory = {
      ...next, revision: 3,
      answerRevisions: [{
        id: 'answer-r1', questionId: 'q1', revision: 1, epistemicStatus: 'complete' as const,
        content: 'Answer', claimIds: [], claimSourceLinks: [], sourceRefIds: [], depthLevel: 0 as const,
        perspectiveTags: [], implementationEvidenceIds: [], unresolvedContradictionIds: [],
        crossCheckRecorded: false, knownUnknowns: [],
        createdAt: now, createdBy: 'researcher',
      }],
    };
    await expect(store.saveCheckpoint(changedHistory, 2)).resolves.toBeUndefined();
    const mutatedHistory = {
      ...changedHistory, revision: 4,
      answerRevisions: changedHistory.answerRevisions.map((answer) => ({ ...answer, content: 'rewritten' })),
    };
    await expect(store.saveCheckpoint(mutatedHistory, 3)).rejects.toThrow(/append-only/);
  });

  it('round-trips resolution history and prevents rewriting prior decisions', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    const source = {
      id: 'source-1', uri: 'https://example.test/source', title: 'Primary source',
      retrievedAt: now,
    };
    const entry = {
      id: 'resolution-1', contradictionId: 'conflict-1', action: 'review' as const,
      outcome: 'unresolved' as const, reason: 'Evidence remains inconclusive.',
      reviewedBy: 'researcher', at: now,
      evidenceRefs: [{ sourceRefId: 'source-1', start: 3, end: 12 }],
    };
    const answer = {
      id: 'answer-r1', questionId: 'q1', revision: 1, epistemicStatus: 'contradicted' as const,
      content: 'Conflicting evidence.', claimIds: ['claim-1'],
      claimSourceLinks: [{ claimId: 'claim-1', sourceRefId: 'source-1' }],
      sourceRefIds: ['source-1'], depthLevel: 1 as const, perspectiveTags: [],
      implementationEvidenceIds: [], unresolvedContradictionIds: ['conflict-1'],
      crossCheckRecorded: true, knownUnknowns: [], createdAt: now, createdBy: 'researcher',
      contradictions: [{
        id: 'conflict-1', claimId: 'claim-1', status: 'open' as const,
        supporting: [{ sourceRefId: 'source-1', start: 3, end: 8 }],
        opposing: [{ sourceRefId: 'source-1', start: 9, end: 12 }],
        followUpQuestion: 'Which passage is more reliable?',
      }],
    };
    const persisted = {
      ...value, sources: [source], answerRevisions: [answer], resolutionHistory: [entry],
    };
    await store.create(persisted);
    await expect(store.get(value.id)).resolves.toEqual(persisted);

    const appended = {
      ...persisted, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z',
      resolutionHistory: [...persisted.resolutionHistory, {
        ...entry, id: 'resolution-2', action: 'reopen' as const,
        outcome: 'scope_difference' as const, at: '2026-12-21T10:01:00.000Z',
      }],
    };
    await store.saveCheckpoint(appended, 1);
    const rewritten = {
      ...appended, revision: 3,
      resolutionHistory: appended.resolutionHistory.map((item, index) =>
        index === 0 ? { ...item, reason: 'Overwritten decision.' } : item),
    };
    await expect(store.saveCheckpoint(rewritten, 2)).rejects.toThrow(/resolution history.*append-only/);
  });

  it('rejects evidence and resolution records with dangling claim, contradiction, or source references', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    const source = {
      id: 'source-1', uri: 'https://example.test/source', title: 'Primary source',
      retrievedAt: now,
    };
    const baseAnswer = {
      id: 'answer-r1', questionId: 'q1', revision: 1, epistemicStatus: 'answered_unverified' as const,
      content: 'Answer', claimIds: ['claim-1'],
      claimSourceLinks: [{ claimId: 'claim-1', sourceRefId: 'source-1' }],
      sourceRefIds: ['source-1'], depthLevel: 1 as const, perspectiveTags: [],
      implementationEvidenceIds: [], unresolvedContradictionIds: [],
      crossCheckRecorded: false, knownUnknowns: [], createdAt: now, createdBy: 'researcher',
    };
    await expect(store.create({
      ...value, sources: [source],
      answerRevisions: [{ ...baseAnswer, quoteEvidence: [{
        claimId: 'claim-1', sourceRefId: 'missing-source', quote: 'Text',
        status: 'exact_match' as const, start: 0, end: 4, uri: source.uri, retrievedAt: now,
      }] }],
    })).rejects.toThrow(/unknown claim\/source reference/);

    await expect(store.create({
      ...value, sources: [source], resolutionHistory: [{
        id: 'resolution-1', contradictionId: 'missing-conflict', action: 'review' as const,
        outcome: 'unresolved' as const, reason: 'Still unclear.', reviewedBy: 'researcher',
        at: now, evidenceRefs: [{ sourceRefId: 'source-1', start: 0, end: 4 }],
      }],
    })).rejects.toThrow(/unknown contradiction, claim, or source references/);
  });

  it('compares Question Grid timestamps by instant rather than timezone string order', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = {
      ...session(),
      grid: { ...session().grid, updatedAt: '2026-12-21T12:00:00+02:00' },
    };
    await store.create(value);
    const laterInstant = {
      ...value, revision: 2, updatedAt: '2026-12-21T10:30:00.000Z',
      grid: { ...value.grid, topicTitle: 'Updated title', updatedAt: '2026-12-21T10:30:00.000Z' },
    };
    await expect(store.saveCheckpoint(laterInstant, 1)).resolves.toBeUndefined();

    const earlierInstant = {
      ...laterInstant, revision: 3, updatedAt: '2026-12-21T10:31:00.000Z',
      grid: { ...laterInstant.grid, topicTitle: 'Older title', updatedAt: '2026-12-21T12:29:00+03:00' },
    };
    await expect(store.saveCheckpoint(earlierInstant, 2)).rejects.toThrow(/version cannot move backwards/);
  });

  it('enforces profile and grid snapshot identity/version rules at the storage boundary', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    await store.create(value);

    await expect(store.saveCheckpoint({
      ...value, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z',
      profile: { ...value.profile, updatedAt: '2026-12-21T10:01:00.000Z' },
    }, 1)).rejects.toThrow(/profile\/grid version cannot move backwards/);

    await expect(store.saveCheckpoint({
      ...value, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z',
      profile: {
        ...value.profile, version: 2, createdAt: '2026-12-21T09:00:00.000Z',
        updatedAt: '2026-12-21T10:01:00.000Z',
      },
    }, 1)).rejects.toThrow(/profile\/grid version cannot move backwards/);

    await expect(store.saveCheckpoint({
      ...value, revision: 2, updatedAt: '2026-12-21T10:01:00.000Z',
      grid: { ...value.grid, id: value.grid.id, createdAt: '2026-12-21T09:00:00.000Z',
        updatedAt: '2026-12-21T10:01:00.000Z' },
    }, 1)).rejects.toThrow(/profile\/grid version cannot move backwards/);
    expect((await store.get(value.id))?.revision).toBe(1);
  });

  it('claims and explicitly recovers a running session with monotonically increasing fencing epochs', async () => {
    const store = new DexieTopicResearchSessionStore();
    await store.create(session());
    const claimed = await store.claimForRun('trs-1', now, 'worker-a');
    expect(claimed?.runLease).toEqual({ ownerId: 'worker-a', fencingEpoch: 1, acquiredAt: now });
    expect(await store.claimForRun('trs-1', now, 'worker-b')).toBeNull();

    const recovered = await store.recoverRunningSession(
      'trs-1', 1, '2026-12-21T10:05:00.000Z', 'worker-b',
    );
    expect(recovered?.runLease).toEqual({
      ownerId: 'worker-b', fencingEpoch: 2, acquiredAt: '2026-12-21T10:05:00.000Z',
    });
    expect(await store.recoverRunningSession('trs-1', 1, now, 'worker-c')).toBeNull();
  });

  it('refuses to overflow persisted run fencing epochs', async () => {
    const store = new DexieTopicResearchSessionStore();
    const exhausted = {
      ...session(), status: 'paused' as const,
      runLease: { ownerId: 'worker-old', fencingEpoch: Number.MAX_SAFE_INTEGER, acquiredAt: now },
    };
    await store.create(exhausted);
    await expect(store.claimForRun('trs-1', '2026-12-21T10:05:00.000Z', 'worker-new'))
      .rejects.toThrow(/fencing epoch is exhausted/);

    const running = {
      ...exhausted, status: 'running' as const,
    };
    mocks.rows.set('topic-research:session:trs-1', {
      id: 'topic-research:session:trs-1', value: running,
    });
    await expect(store.recoverRunningSession(
      'trs-1', Number.MAX_SAFE_INTEGER, '2026-12-21T10:06:00.000Z', 'worker-next',
    )).rejects.toThrow(/fencing epoch is exhausted/);
    expect((await store.get('trs-1'))?.runLease?.fencingEpoch).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('rejects invalid run lease inputs before touching persisted sessions', async () => {
    const store = new DexieTopicResearchSessionStore();
    await store.create(session());
    await expect(store.claimForRun('trs-1', 'not-a-date', 'worker-a')).rejects.toThrow();
    await expect(store.claimForRun('trs-1', now, '   ')).rejects.toThrow();
    await expect(store.recoverRunningSession('trs-1', 0, now, 'worker-b')).rejects.toThrow(/positive safe integer/);
    await expect(store.recoverRunningSession('trs-1', 1, 'not-a-date', 'worker-b')).rejects.toThrow();
    expect((await store.get('trs-1'))?.revision).toBe(1);
  });

  it('fences stale workers and persists only the current owner checkpoint', async () => {
    const store = new DexieTopicResearchSessionStore();
    await store.create(session());
    const claimed = await store.claimForRun('trs-1', now, 'worker-a');
    expect(claimed).not.toBeNull();
    const recovered = await store.recoverRunningSession(
      'trs-1', 1, '2026-12-21T10:05:00.000Z', 'worker-b',
    );
    expect(recovered).not.toBeNull();

    const stale = { ...claimed!, revision: claimed!.revision + 1, updatedAt: '2026-12-21T10:06:00.000Z' };
    expect(await store.saveOwned(stale, 'worker-a', 1)).toBe(false);

    const owned = {
      ...recovered!, revision: recovered!.revision + 1, updatedAt: '2026-12-21T10:07:00.000Z',
    };
    expect(await store.saveOwned(owned, 'worker-b', 2)).toBe(true);
    expect((await store.get('trs-1'))?.revision).toBe(4);
  });

  it('rejects duplicate source IDs and invalid dependency graphs at the storage boundary', async () => {
    const store = new DexieTopicResearchSessionStore();
    const value = session();
    const duplicateSource = {
      id: 'source-1', uri: 'https://example.test/a', title: 'Source A', retrievedAt: now,
    };
    await expect(store.create({
      ...value, sources: [duplicateSource, { ...duplicateSource, uri: 'https://example.test/b' }],
    })).rejects.toThrow(/source IDs must be unique/);

    const cyclicGrid = {
      ...value.grid,
      nodes: [
        { ...value.grid.nodes[0]!, dependsOn: [{ questionId: 'q2', kind: 'answer_dependency' as const }] },
        { ...value.grid.nodes[0]!, id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' as const }] },
      ],
    };
    await expect(store.create({ ...value, grid: cyclicGrid })).rejects.toThrow(/Question Grid is invalid.*Cycle detected/);
  });

  it('rejects duplicate profile identities and dangling profile parents', async () => {
    const store = new DexieTopicResearchSessionStore();
    const duplicateProfile = session();
    await expect(store.create({
      ...duplicateProfile,
      profile: { ...duplicateProfile.profile, nodes: [
        ...duplicateProfile.profile.nodes, duplicateProfile.profile.nodes[0]!,
      ] },
    })).rejects.toThrow(/duplicate IDs/);

    await expect(store.create({
      ...session(),
      profile: { ...session().profile, nodes: [{
        id: 'orphan', title: 'Orphan', parentId: 'missing', tags: [],
      }] },
    })).rejects.toThrow(/unresolved parent/);
  });
});
