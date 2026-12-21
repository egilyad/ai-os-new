import { describe, expect, it, vi } from 'vitest';
import { withResearchRetries } from './research-retry';
import type { TopicResearchQuestionExecutor } from './topic-research-orchestrator';

const input = { session: {}, question: {}, idempotencyKey: 'stable' } as Parameters<TopicResearchQuestionExecutor['execute']>[0];
const result = { answer: {}, sources: [] } as unknown as Awaited<ReturnType<TopicResearchQuestionExecutor['execute']>>;
const limits = { maxAttempts: 3, initialDelayMs: 100, maxDelayMs: 1000 };

describe('research retry boundary', () => {
  it('retries transient failures with the same identity and bounded delays', async () => {
    const execute = vi.fn().mockRejectedValueOnce({ status: 429 }).mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce(result);
    const sleep = vi.fn().mockResolvedValue(undefined);
    const wrapped = withResearchRetries({ execute }, { ...limits, sleep,
      classify: (e) => [429, 503].includes((e as { status: number }).status) ? { retry: true } : { retry: false } });
    expect(await wrapped.execute(input)).toBe(result);
    expect(execute.mock.calls).toEqual([[input], [input], [input]]);
    expect(sleep.mock.calls).toEqual([[100], [200]]);
  });

  it('does not retry unknown errors or exceed attempts', async () => {
    const error = new Error('permanent');
    const execute = vi.fn().mockRejectedValue(error);
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(withResearchRetries({ execute }, { ...limits, sleep, classify: () => ({ retry: false }) }).execute(input)).rejects.toBe(error);
    expect(execute).toHaveBeenCalledTimes(1);
    await expect(withResearchRetries({ execute }, { ...limits, sleep, classify: () => ({ retry: true }) }).execute(input)).rejects.toBe(error);
    expect(execute).toHaveBeenCalledTimes(4);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('honors Retry-After or stops if it exceeds the ceiling', async () => {
    const execute = vi.fn().mockRejectedValue(new Error('quota'));
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(withResearchRetries({ execute }, { ...limits, sleep, classify: () => ({ retry: true, retryAfterMs: 800 }) }).execute(input)).rejects.toThrow('quota');
    expect(sleep.mock.calls).toEqual([[800], [800]]);
    await expect(withResearchRetries({ execute }, { ...limits, sleep, classify: () => ({ retry: true, retryAfterMs: 1001 }) }).execute(input)).rejects.toThrow('quota');
    expect(execute).toHaveBeenCalledTimes(4);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid limits', () => {
    expect(() => withResearchRetries({ execute: vi.fn() }, { ...limits, maxAttempts: 0, sleep: vi.fn(), classify: () => ({ retry: false }) })).toThrow();
  });
});
