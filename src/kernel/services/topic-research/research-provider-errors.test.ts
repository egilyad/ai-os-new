import { describe, expect, it } from 'vitest';
import { classifyResearchProviderFailure as classify } from './research-provider-errors';

describe('research provider failure classification', () => {
  it('retries temporary rate limits and gateway failures', () => {
    expect(classify({ status: 429, retryAfterMs: 500 })).toEqual({ retry: true, retryAfterMs: 500 });
    for (const status of [502, 503, 504]) expect(classify({ status })).toEqual({ retry: true });
  });
  it('does not retry exhausted quota, credentials or unknown errors', () => {
    for (const code of ['insufficient_quota', 'quota_exhausted', 'billing_disabled', 'invalid_api_key']) {
      expect(classify({ status: 429, code })).toEqual({ retry: false });
    }
    for (const error of [null, '429', new Error('503'), { status: 401 }, { status: 400 }]) {
      expect(classify(error)).toEqual({ retry: false });
    }
  });
  it('rejects invalid retry hints', () => {
    for (const retryAfterMs of [-1, NaN, Infinity]) expect(classify({ status: 429, retryAfterMs })).toEqual({ retry: false });
  });
});
