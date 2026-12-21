import { describe, expect, it, vi } from 'vitest';
import { RouterFallbackResolver } from './router-fallback-resolver';
import type { ApiKey } from '../types/metrics-types';

const geminiKey = { id: 'gemini-1', provider: 'gemini', status: 'active' } as ApiKey;
const groqKey = { id: 'groq-1', provider: 'groq', status: 'active' } as ApiKey;
const paidKey = { id: 'openrouter-1', provider: 'openrouter', status: 'active' } as ApiKey;

function createResolver(chain: Array<{ provider: string }>, keys: ApiKey[]) {
    const selected = new Map<string, ApiKey>([
        ['gemini', geminiKey],
        ['groq', groqKey],
        ['openrouter', paidKey],
    ]);
    return new RouterFallbackResolver({
        keyService: {
            getPoolKeys: (provider: string) => keys.filter((key) => key.provider === provider),
            selectFromPool: (provider: string) => selected.get(provider),
            selectWithBurst: undefined,
            canUseKey: () => ({ can: true }),
            getKeys: () => keys,
        },
        budgetService: { canUseProvider: () => true },
        routingPolicyService: {
            getFallbackChain: () => chain,
            setFallbackChain: vi.fn(),
        },
        decisionRecorder: { recordDecision: vi.fn() },
    } as never);
}

describe('RouterFallbackResolver free-only policy', () => {
    it('skips paid providers and resolves Groq only after Gemini is unavailable', () => {
        const resolver = createResolver(
            [{ provider: 'openrouter' }, { provider: 'groq' }],
            [paidKey, groqKey],
        );
        expect(resolver.resolveWithFallback('free_first')).toEqual({
            key: groqKey,
            provider: 'groq',
        });
    });

    it('restores Gemini as primary even when a saved chain contains only Groq', () => {
        const resolver = createResolver([{ provider: 'groq' }], [geminiKey, groqKey]);
        expect(resolver.resolveWithFallback('free_first')).toEqual({
            key: geminiKey,
            provider: 'gemini',
        });
    });

    it('does not use a paid provider in the last-resort active-key scan', () => {
        const resolver = createResolver([{ provider: 'openrouter' }], [paidKey]);
        expect(resolver.resolveWithFallback('free_first')).toBeNull();
    });
});
