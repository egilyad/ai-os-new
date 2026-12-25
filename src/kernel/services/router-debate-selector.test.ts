import { describe, expect, it, vi } from 'vitest';
import { RouterDebateSelector } from './router-debate-selector';
import type { ApiKey } from '../types/metrics-types';

const geminiKey = { id: 'gemini-1', provider: 'gemini', status: 'active' } as ApiKey;
const groqKey = { id: 'groq-1', provider: 'groq', status: 'active' } as ApiKey;
const paidKey = { id: 'openrouter-1', provider: 'openrouter', status: 'active' } as ApiKey;

function createSelector(keys: ApiKey[]) {
    return new RouterDebateSelector({
        keyService: {
            getKeys: () => keys,
            isProviderCircuitOpen: () => false,
            isProviderRateLimited: () => false,
            isKeyInBackoff: () => ({ backoff: false, remainingMs: 0 }),
        },
        kernel: { getState: () => ({ providers: {} }) },
        decisionRecorder: { logDebateSkip: vi.fn() },
    } as never);
}

describe('RouterDebateSelector free-only policy', () => {
    it('uses Gemini only when a healthy Gemini key exists', () => {
        const selector = createSelector([geminiKey, groqKey, paidKey]);
        const providers = selector.getDebateProviders(3);
        expect(providers.length).toBeGreaterThan(0);
        expect(providers.every((item) => item.provider === 'gemini')).toBe(true);
    });

    it('uses Groq only when Gemini is unavailable', () => {
        const selector = createSelector([groqKey, paidKey]);
        const providers = selector.getDebateProviders(3);
        expect(providers.length).toBeGreaterThan(0);
        expect(providers.every((item) => item.provider === 'groq')).toBe(true);
    });
});
