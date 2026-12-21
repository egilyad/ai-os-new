import { describe, expect, it } from 'vitest';
import type { SesPersistedSession, SesSessionStore } from '../../contracts/ses';
import { SesSessionService } from './ses-session-service';

function memoryStore(): SesSessionStore {
  const records = new Map<string, SesPersistedSession>();
  return {
    async create(session) { records.set(session.id, session); },
    async get(id) { return records.get(id) ?? null; },
    async claim(id, updatedAt) {
      const current = records.get(id);
      if (!current || current.status === 'running' || current.status === 'completed') return null;
      const claimed = { ...current, status: 'running' as const, errorMessage: undefined, updatedAt };
      records.set(id, claimed);
      return claimed;
    },
    async list() { return [...records.values()]; },
    async save(session) {
      if (!records.has(session.id)) throw new Error('missing');
      records.set(session.id, session);
    },
  };
}

describe('SesSessionService', () => {
  it('persists accepted history and resumes within the same total attempt budget', async () => {
    const controller = new AbortController();
    let calls = 0;
    const service = new SesSessionService(memoryStore(), () => ({
      async generateCandidate() {
        calls += 1;
        if (calls === 1) {
          controller.abort();
          return { summary: 'First', content: 'A distinct first candidate', score: 0.9 };
        }
        return { summary: 'Second', content: 'A distinct second candidate', score: 0.9 };
      },
    }));
    await service.createSession('ses-1', {
      targetCount: 2, maxAttemptsPerStep: 2, maxTotalAttempts: 3, maxHistoryItems: 3,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    }, {
      question: 'Generate distinct ideas', provider: 'test', model: 'test-model',
      maxTokens: 256, requestsPerMinute: 60, tokensPerMinute: 6000,
    });
    const paused = await service.runSession('ses-1', controller.signal);
    expect(paused.status).toBe('paused');
    expect(paused.accepted).toHaveLength(1);
    expect(paused.totalAttempts).toBe(1);
    const completed = await service.runSession('ses-1');
    expect(completed.status).toBe('completed');
    expect(completed.accepted).toHaveLength(2);
    expect(completed.totalAttempts).toBe(2);
    expect(completed.attempts).toHaveLength(2);
  });
});
