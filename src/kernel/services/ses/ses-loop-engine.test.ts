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
    expect(result.accepted).toHaveLength(1);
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
