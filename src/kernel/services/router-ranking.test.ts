import { describe, expect, it, vi } from 'vitest';
import { RouterRankingService } from './router-ranking';
import type { ApiKey } from '../types/metrics-types';

const geminiKey = {
    id: 'gemini-1',
    provider: 'gemini',
    status: 'active',
    tags: ['tier:free'],
} as ApiKey;
const groqKey = {
    id: 'groq-1',
    provider: 'groq',
    status: 'active',
    tags: ['tier:free'],
} as ApiKey;
const paidKey = {
    id: 'openrouter-1',
    provider: 'openrouter',
    status: 'active',
    tags: ['tier:free'],
} as ApiKey;

function createRanking(keys: ApiKey[]) {
    return new RouterRankingService({
        kernel: { getState: () => ({}) },
        keyService: {
            getKeys: () => keys,
            canUseKey: () => ({ can: true }),
            isKeyInBackoff: () => ({ backoff: false, remainingMs: 0 }),
            isProviderCircuitOpen: () => false,
            isProviderRateLimited: () => false,
        },
        budgetService: { getBudgetInfo: () => ({ providerBudgets: [] }) },
        policyService: { checkAgentPolicy: () => ({ allowed: true }) },
        routingPolicyService: {
            calculateLatencyPenalty: () => 0,
            calculateCostPenalty: () => 0,
            calculateBudgetPenalty: () => 0,
        },
        pricingService: { getPricingForModel: () => undefined },
        eventBus: { emit: vi.fn() },
        getConfig: () => ({}),
        decisionRecorder: { recordDecision: vi.fn() },
        classifyRequest: () => ({}) ,
        resolveProfileForRequest: () => 'default',
        getActiveProfile: () => ({}),
        decisionHistory: [],
        simulationHistory: [],
        maxDecisions: 20,
    } as never);
}

describe('RouterRankingService free-only policy', () => {
    it('filters paid providers and orders free-first keys Gemini before Groq', () => {
        const ranking = createRanking([groqKey, paidKey, geminiKey]);
        const selected = ranking.getRankedProviders('free_first', 'test');
        expect(selected.map((key) => key.provider)).toEqual(['gemini', 'groq']);
    });

    it('allows an untagged Groq key but still excludes paid providers', () => {
        const untaggedGroq = { ...groqKey, tags: [] } as ApiKey;
        const ranking = createRanking([paidKey, untaggedGroq]);
        expect(ranking.getRankedProviders('free_first', 'test').map((key) => key.provider)).toEqual(['groq']);
    });
});
