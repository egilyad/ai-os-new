import type { ResearchRetryDecision } from './research-retry';

/**
 * Classify normalized provider errors, not arbitrary exception messages.
 * Provider adapters must distinguish exhausted quota from a temporary rate limit.
 */
export interface ResearchProviderFailure {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterMs?: number;
}

export function classifyResearchProviderFailure(error: unknown): ResearchRetryDecision {
  if (typeof error !== 'object' || error === null) return { retry: false };
  const failure = error as Partial<ResearchProviderFailure>;
  if (failure.code === 'insufficient_quota' || failure.code === 'quota_exhausted'
    || failure.code === 'billing_disabled' || failure.code === 'invalid_api_key') return { retry: false };
  if (failure.status !== 429 && failure.status !== 502
    && failure.status !== 503 && failure.status !== 504) return { retry: false };
  if (failure.retryAfterMs !== undefined
    && (!Number.isFinite(failure.retryAfterMs) || failure.retryAfterMs < 0)) return { retry: false };
  return failure.retryAfterMs === undefined
    ? { retry: true } : { retry: true, retryAfterMs: failure.retryAfterMs };
}
