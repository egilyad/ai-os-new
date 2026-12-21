import type { TopicResearchQuestionExecutor } from './topic-research-orchestrator';

/** Provider adapters must classify errors explicitly; unknown errors are permanent. */
export type ResearchRetryDecision =
  | { readonly retry: false }
  | { readonly retry: true; readonly retryAfterMs?: number };

export interface ResearchRetryOptions {
  readonly maxAttempts: number;
  readonly initialDelayMs: number;
  readonly maxDelayMs: number;
  readonly classify: (error: unknown) => ResearchRetryDecision;
  readonly sleep: (ms: number) => Promise<void>;
}

/**
 * Retry only the injected provider call. The caller retains the same operation
 * identity across attempts; journal ownership and persistence remain outside
 * this wrapper. No paid provider or implicit network access is introduced.
 */
export function withResearchRetries(
  executor: TopicResearchQuestionExecutor,
  options: ResearchRetryOptions,
): TopicResearchQuestionExecutor {
  const { maxAttempts, initialDelayMs, maxDelayMs } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10
    || !Number.isFinite(initialDelayMs) || initialDelayMs < 0
    || !Number.isFinite(maxDelayMs) || maxDelayMs < initialDelayMs) {
    throw new Error('Invalid research retry limits');
  }
  return {
    async execute(input) {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await executor.execute(input);
        } catch (error) {
          const decision = options.classify(error);
          if (!decision.retry || attempt >= maxAttempts) throw error;
          const hint = decision.retryAfterMs;
          // Never retry earlier than a valid provider Retry-After hint.
          // If it exceeds the configured ceiling, stop instead of ignoring it.
          if (hint !== undefined && (!Number.isFinite(hint) || hint < 0 || hint > maxDelayMs)) throw error;
          const delay = Math.min(maxDelayMs, Math.max(initialDelayMs * 2 ** (attempt - 1), hint ?? 0));
          await options.sleep(delay);
        }
      }
    },
  };
}
