import { describe, expect, it } from 'vitest';
import type { SesPersistedSession, SesSessionStore } from '../../contracts/ses';
import type { AnalysisDatasetPort } from '../../contracts/stochastic-analysis-dataset-port';
import { SesSessionService } from './ses-session-service';

function memoryStore(): SesSessionStore {
  const records = new Map<string, SesPersistedSession>();
  return {
    async create(session) {
      if (records.has(session.id)) throw new Error('duplicate');
      records.set(session.id, session);
    },
    async get(id) { return records.get(id) ?? null; },
    async list() { return [...records.values()]; },
    async save(session) {
      if (!records.has(session.id)) throw new Error('missing');
      records.set(session.id, session);
    },
    async claimForRun(id, startedAt, ownerId = 'legacy-owner') {
      const current = records.get(id);
      if (!current || current.status === 'running' || current.status === 'completed') return null;
      const claimed = {
        ...current, status: 'running' as const,
        runLease: { ownerId, fencingEpoch: (current.runLease?.fencingEpoch ?? 0) + 1, acquiredAt: startedAt },
        updatedAt: startedAt,
      };
      records.set(id, claimed);
      return claimed;
    },
    async claimForResume(id, expectedEpoch, config, startedAt, ownerId) {
      const current = records.get(id);
      if (!current || (current.status !== 'paused' && current.status !== 'failed') ||
          (current.runLease?.fencingEpoch ?? 0) !== expectedEpoch) return null;
      const claimed = {
        ...current, config, status: 'running' as const, errorMessage: undefined, stopReason: undefined,
        runLease: { ownerId, fencingEpoch: expectedEpoch + 1, acquiredAt: startedAt },
        updatedAt: startedAt,
      };
      records.set(id, claimed);
      return claimed;
    },
    async recoverRunningSession(id, expectedEpoch, startedAt, ownerId) {
      const current = records.get(id);
      if (!current || current.status !== 'running' ||
          (current.runLease?.fencingEpoch ?? 0) !== expectedEpoch) return null;
      const recovered = {
        ...current, status: 'running' as const,
        runLease: { ownerId, fencingEpoch: expectedEpoch + 1, acquiredAt: startedAt },
        updatedAt: startedAt,
      };
      records.set(id, recovered);
      return recovered;
    },
    async saveOwned(session, ownerId, fencingEpoch) {
      const current = records.get(session.id);
      if (!current || current.status !== 'running' ||
          current.runLease?.ownerId !== ownerId ||
          current.runLease.fencingEpoch !== fencingEpoch) return false;
      records.set(session.id, session);
      return true;
    },
  };
}

const config = {
  targetCount: 2,
  maxAttemptsPerStep: 2,
  maxTotalAttempts: 3,
  maxHistoryItems: 3,
  minScoreThreshold: 0.5,
  similarityDuplicateThreshold: 0.8,
};

const execution = {
  question: 'Find distinct methods for local-first knowledge retrieval.',
  provider: 'openai',
  model: 'model-a',
  maxTokens: 512,
  requestsPerMinute: 30,
  tokensPerMinute: 20_000,
};

describe('SesSessionService', () => {
  it('persists accepted checkpoints and resumes within the same total attempt budget', async () => {
    const controller = new AbortController();
    let calls = 0;
    const service = new SesSessionService(memoryStore(), () => ({
      async generateCandidate() {
        calls += 1;
        if (calls === 1) return { summary: 'First', content: 'A distinct first candidate', score: 0.9 };
        if (calls === 2) {
          controller.abort();
          return { summary: 'Discarded', content: 'Candidate returned after abort', score: 0.9 };
        }
        return { summary: 'Second', content: 'A distinct second candidate', score: 0.9 };
      },
    }));
    await service.createSession('ses-1', config, execution);
    const paused = await service.runSession('ses-1', controller.signal);
    expect(paused.status).toBe('paused');
    expect(paused.accepted).toHaveLength(1);
    expect(paused.totalAttempts).toBe(2);
    expect(paused.attempts).toHaveLength(2);
    const completed = await service.runSession('ses-1');
    expect(completed.status).toBe('completed');
    expect(completed.accepted).toHaveLength(2);
    expect(completed.totalAttempts).toBe(3);
    expect(completed.attempts).toHaveLength(3);
  });

  it('recovers a stale run and prevents the previous tab from overwriting it', async () => {
    const store = memoryStore();
    let markStarted!: () => void;
    let releaseOriginal!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const originalGate = new Promise<void>((resolve) => { releaseOriginal = resolve; });
    const originalService = new SesSessionService(store, () => ({
      async generateCandidate() {
        markStarted();
        await originalGate;
        return { summary: 'Old tab', content: 'Result from the previous worker.', score: 0.9 };
      },
    }));
    const recoveryService = new SesSessionService(store, () => ({
      async generateCandidate() {
        return { summary: 'Recovered tab', content: 'Result from the recovered worker.', score: 0.95 };
      },
    }));

    await originalService.createSession('ses-recovery', { ...config, targetCount: 1 }, execution);
    const oldRun = originalService.runSession('ses-recovery');
    await started;
    const running = await store.get('ses-recovery');
    const expectedEpoch = running?.runLease?.fencingEpoch ?? 0;

    const recovered = await recoveryService.recoverStaleSession('ses-recovery', expectedEpoch);
    expect(recovered.status).toBe('completed');
    expect(recovered.runLease?.fencingEpoch).toBe(expectedEpoch + 1);
    expect(recovered.accepted[0]?.summary).toBe('Recovered tab');

    releaseOriginal();
    await expect(oldRun).rejects.toThrow(/ownership was lost/);
    expect(await store.get('ses-recovery')).toMatchObject({
      status: 'completed',
      accepted: [expect.objectContaining({ summary: 'Recovered tab' })],
    });
  });

  it('stops an active session through the service-owned controller', async () => {
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const service = new SesSessionService(memoryStore(), () => ({
      async generateCandidate(_context, signal) {
        markStarted();
        return new Promise((resolve) => {
          const candidate = { summary: 'Interrupted', content: 'Candidate returned after pause.', score: 0.9 };
          if (signal?.aborted) resolve(candidate);
          else signal?.addEventListener('abort', () => resolve(candidate), { once: true });
        });
      },
    }));
    await service.createSession('ses-stop', { ...config, targetCount: 1 }, execution);
    const running = service.runSession('ses-stop');
    await started;
    expect(service.stopSession('ses-stop')).toBe(true);
    const paused = await running;
    expect(paused.status).toBe('paused');
    expect(paused.stopReason).toBe('aborted');
    expect(paused.accepted).toHaveLength(0);
    expect(paused.attempts[0]?.rejectionReason).toBe('aborted_before_acceptance');
    expect(service.stopSession('ses-stop')).toBe(false);
  });

  it('exposes stochastic and role datasets through the shared analysis port', async () => {
    const dataset = {
      datasetId: 'role-experiment:experiment-1',
      sourceKind: 'role-experiment' as const,
      title: 'Role experiment',
      createdAt: '2026-12-21T00:00:00.000Z',
      updatedAt: '2026-12-21T00:01:00.000Z',
      totalItems: 1,
      acceptedItems: 1,
    };
    const item = {
      itemId: 'run-1', runId: 'experiment-1', attemptIndex: 1, promptDigest: 'prompt-digest',
      outputText: 'Role output', status: 'accepted' as const,
      createdAt: '2026-12-21T00:01:00.000Z',
    };
    const port = {
      async listDatasets() { return [dataset]; },
      async getDatasetMeta(id: string) { return id === dataset.datasetId ? dataset : null; },
      async readItems() { return [item]; },
    } as unknown as AnalysisDatasetPort;
    const seenReferences: unknown[] = [];
    const service = new SesSessionService(memoryStore(), () => ({
      async generateCandidate(context) {
        seenReferences.push(context.referenceItems);
        return { summary: 'Fresh SES candidate', content: 'A new candidate informed by reference data.', score: 0.9 };
      },
    }), () => '2026-12-21T00:00:00.000Z', port);

    await expect(service.listDatasets('role-experiment')).resolves.toEqual([dataset]);
    await expect(service.getDatasetMeta(dataset.datasetId)).resolves.toEqual(dataset);
    await expect(service.readDatasetItems(dataset.datasetId)).resolves.toEqual([item]);
    const session = await service.createSession('ses-reference', {
      ...config, targetCount: 1,
    }, {
      ...execution, referenceDatasetId: dataset.datasetId,
    });
    expect(session.referenceItems).toMatchObject([{
      sourceKind: 'role-experiment',
      itemId: 'run-1',
      status: 'accepted',
      outputText: 'Role output',
    }]);
    const completed = await service.runSession('ses-reference');
    expect(completed.accepted).toHaveLength(1);
    expect(seenReferences[0]).toMatchObject([{
      sourceKind: 'role-experiment',
      itemId: 'run-1',
      status: 'accepted',
      outputText: 'Role output',
    }]);
  });

  it('resumes an exhausted session only after its persisted budgets are increased', async () => {
    let calls = 0;
    const service = new SesSessionService(memoryStore(), () => ({
      async generateCandidate() {
        calls += 1;
        return calls === 1
          ? { summary: 'Weak', content: 'Below the configured score threshold', score: 0.1 }
          : { summary: 'Accepted', content: 'A distinct candidate above threshold', score: 0.9 };
      },
    }));
    await service.createSession('ses-budget', {
      ...config,
      targetCount: 1,
      maxAttemptsPerStep: 1,
      maxTotalAttempts: 1,
    }, execution);
    const paused = await service.runSession('ses-budget');
    expect(paused.status).toBe('paused');
    expect(paused.stopReason).toBe('max_attempts_per_step');
    const completed = await service.resumeSession('ses-budget', {
      maxAttemptsPerStep: 2,
      maxTotalAttempts: 2,
    });
    expect(completed.status).toBe('completed');
    expect(completed.totalAttempts).toBe(2);
    expect(completed.accepted).toHaveLength(1);
    expect(completed.attempts).toHaveLength(2);
  });
});
