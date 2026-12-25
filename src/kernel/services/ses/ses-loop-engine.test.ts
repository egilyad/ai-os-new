import { describe, expect, it } from 'vitest';
import { SesLoopEngine } from './ses-loop-engine';
import type { SesCandidateProposal, SesIterationExecutor } from '../../contracts/ses';

describe('SesLoopEngine', () => {
  it('rejects duplicate candidates and accepts distinct ones until targetCount', async () => {
    const queue: SesCandidateProposal[] = [
      { summary: 'Alpha idea', content: 'Build fast local cache engine', score: 0.9 },
      { summary: 'Alpha idea', content: 'Build fast local cache engine', score: 0.95 },
      { summary: 'Beta idea', content: 'Design graph merge resolver service', score: 0.85 },
    ];
    let idx = 0;
    const executor: SesIterationExecutor = {
      async generateCandidate() {
        const next = queue[idx] ?? { summary: 'Fallback', content: `Unique item ${idx}`, score: 0.8 };
        idx += 1;
        return next;
      },
    };
    const result = await new SesLoopEngine(executor).run({
      targetCount: 2, maxAttemptsPerStep: 3, maxTotalAttempts: 6, maxHistoryItems: 5,
      minScoreThreshold: 0.7, similarityDuplicateThreshold: 0.75,
    });
    expect(result.stopReason).toBe('target_reached');
    expect(result.accepted).toHaveLength(2);
    expect(result.rejectedDuplicates).toBe(1);
    expect(result.totalAttempts).toBe(3);
  });

  it('stops cleanly when aborted', async () => {
    const controller = new AbortController();
    const executor: SesIterationExecutor = {
      async generateCandidate() {
        controller.abort();
        return { summary: 'One', content: 'First item content', score: 0.9 };
      },
    };
    const result = await new SesLoopEngine(executor).run({
      targetCount: 3, maxAttemptsPerStep: 2, maxTotalAttempts: 5, maxHistoryItems: 5,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    }, { signal: controller.signal });
    expect(result.stopReason).toBe('aborted');
    expect(result.accepted).toHaveLength(0);
  });

  it('does not add rejected candidates to accepted history', async () => {
    const contexts: number[] = [];
    const executor: SesIterationExecutor = {
      async generateCandidate(ctx) {
        contexts.push(ctx.acceptedHistory.length);
        return contexts.length === 1
          ? { summary: 'Bad', content: 'too low score', score: 0.1 }
          : { summary: 'Good', content: 'distinct useful content here', score: 0.9 };
      },
    };
    const result = await new SesLoopEngine(executor).run({
      targetCount: 1, maxAttemptsPerStep: 2, maxTotalAttempts: 2, maxHistoryItems: 3,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    });
    expect(contexts).toEqual([0, 0]);
    expect(result.accepted).toHaveLength(1);
    expect(result.attempts[0]?.accepted).toBe(false);
  });

  it('bounds accepted history while retaining all exclusion fingerprints', async () => {
    const seen: string[][] = [];
    const labels = ['Alpha', 'Beta', 'Gamma'];
    let index = 0;
    const executor: SesIterationExecutor = {
      async generateCandidate(ctx) {
        seen.push(ctx.acceptedHistory.map((item) => item.summary));
        const label = labels[index++];
        return { summary: label + ' candidate', content: 'Distinct architecture concept ' + label + ' unique', score: 0.9 };
      },
    };
    const result = await new SesLoopEngine(executor).run({
      targetCount: 3, maxAttemptsPerStep: 1, maxTotalAttempts: 3, maxHistoryItems: 1,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    });
    expect(result.accepted).toHaveLength(3);
    expect(seen).toEqual([[], ['Alpha candidate'], ['Beta candidate']]);
    expect(result.accepted[2]?.fingerprint).toBeTruthy();
  });

  it('stops at maxTotalAttempts when no candidate reaches the score threshold', async () => {
    const result = await new SesLoopEngine({
      async generateCandidate() {
        return { summary: 'Weak candidate', content: 'Insufficient evidence', score: 0.1 };
      },
    }).run({
      targetCount: 1, maxAttemptsPerStep: 5, maxTotalAttempts: 3, maxHistoryItems: 2,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    });
    expect(result.stopReason).toBe('max_total_attempts');
    expect(result.totalAttempts).toBe(3);
    expect(result.attempts).toHaveLength(3);
    expect(result.accepted).toHaveLength(0);
  });

  it('waits for durable persistence before adding an accepted item to history', async () => {
    let persisted = false;
    const result = await new SesLoopEngine({
      async generateCandidate() {
        return { summary: 'Persisted', content: 'Durable candidate content', score: 0.9 };
      },
    }).run({
      targetCount: 1, maxAttemptsPerStep: 1, maxTotalAttempts: 1, maxHistoryItems: 2,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    }, {
      onCheckpoint: async (snapshot) => {
        await Promise.resolve();
        expect(snapshot.accepted[0]?.summary).toBe('Persisted');
        persisted = true;
      },
    });
    expect(persisted).toBe(true);
    expect(result.accepted).toHaveLength(1);
    expect(result.attempts[0]?.accepted).toBe(true);
  });

  it('does not accept a candidate when durable persistence fails', async () => {
    const result = await new SesLoopEngine({
      async generateCandidate() {
        return { summary: 'Not persisted', content: 'Candidate content', score: 0.9 };
      },
    }).run({
      targetCount: 1, maxAttemptsPerStep: 1, maxTotalAttempts: 1, maxHistoryItems: 2,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    }, {
      onCheckpoint: async (snapshot) => {
        if (snapshot.accepted.length) throw new Error('disk unavailable');
      },
    });
    expect(result.stopReason).toBe('executor_error');
    expect(result.accepted).toHaveLength(0);
    expect(result.attempts).toHaveLength(0);
    expect(result.errorMessage).toContain('disk unavailable');
  });

  it('stops after maxAttemptsPerStep and can resume with a larger per-step budget', async () => {
    const executor: SesIterationExecutor = {
      async generateCandidate(ctx) {
        return ctx.attempt === 1
          ? { summary: 'Weak', content: 'Below threshold candidate', score: 0.1 }
          : { summary: 'Strong', content: 'Distinct candidate above threshold', score: 0.9 };
      },
    };
    const first = await new SesLoopEngine(executor).run({
      targetCount: 1, maxAttemptsPerStep: 1, maxTotalAttempts: 5, maxHistoryItems: 2,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    });
    expect(first.stopReason).toBe('max_attempts_per_step');
    expect(first.totalAttempts).toBe(1);
    const resumed = await new SesLoopEngine(executor).run({
      targetCount: 1, maxAttemptsPerStep: 2, maxTotalAttempts: 5, maxHistoryItems: 2,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    }, {
      initialAccepted: first.accepted,
      initialAttempts: first.attempts,
      initialTotalAttempts: first.totalAttempts,
      initialRejectedDuplicates: first.rejectedDuplicates,
    });
    expect(resumed.stopReason).toBe('target_reached');
    expect(resumed.accepted).toHaveLength(1);
    expect(resumed.attempts.map((attempt) => attempt.attempt)).toEqual([1, 2]);
  });

  it('rejects out-of-range model scores as executor errors', async () => {
    const result = await new SesLoopEngine({
      async generateCandidate() {
        return { summary: 'Invalid', content: 'Invalid score content', score: 2 };
      },
    }).run({
      targetCount: 1, maxAttemptsPerStep: 1, maxTotalAttempts: 1, maxHistoryItems: 1,
      minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
    });
    expect(result.stopReason).toBe('executor_error');
    expect(result.errorMessage).toContain('0..1');
    expect(result.accepted).toHaveLength(0);
  });

  it('rejects invalid configuration before invoking executor', async () => {
    let called = false;
    const engine = new SesLoopEngine({ async generateCandidate() { called = true; return { summary:'x', content:'y', score:1 }; } });
    await expect(engine.run({
      targetCount: 0, maxAttemptsPerStep: 1, maxTotalAttempts: 1, maxHistoryItems: 1,
      minScoreThreshold: 0, similarityDuplicateThreshold: 0.8,
    })).rejects.toThrow('targetCount');
    expect(called).toBe(false);
  });
});
