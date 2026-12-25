import { describe, expect, it, vi } from 'vitest';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import type { SesIterationContext } from '../../contracts/ses';
import { StochasticSesIterationExecutor } from './stochastic-ses-iteration-executor';

const config = {
    question: 'Find distinct ways to improve local-first knowledge systems.',
    provider: 'openai',
    model: 'model-a',
    maxTokens: 700,
    requestsPerMinute: 30,
    tokensPerMinute: 20_000,
    temperature: 0.4,
    topP: 0.9,
    sessionId: 'ses-session-1',
};

const context: SesIterationContext = {
    step: 2,
    attempt: 1,
    acceptedHistory: [{
        id: 'accepted-1',
        step: 1,
        summary: 'Use a local vector index',
        fingerprint: 'local|vector|index',
        score: 0.9,
        content: 'Persist embeddings in a local index.',
        acceptedAt: '2026-12-21T00:00:00.000Z',
    }],
    excludedFingerprints: ['local|vector|index'],
    referenceItems: [{
        sourceKind: 'role-experiment', itemId: 'role-run-1', status: 'pending',
        outputText: 'Compare graph and keyword retrieval results.', score: 0.76,
        createdAt: '2026-12-20T00:00:00.000Z',
    }],
    lastRejectionReason: 'duplicate_similarity:0.91',
};

describe('StochasticSesIterationExecutor', () => {
    it('builds a contextual prompt and uses the shared capacity-gated executor', async () => {
        const execute = vi.fn().mockResolvedValue({
            content: JSON.stringify({
                summary: 'Add graph-aware retrieval',
                content: 'Rank results using graph neighborhood context.',
                score: 0.88,
                tags: ['retrieval', 'graph'],
            }),
            latency: 12,
            tokens: 90,
        });
        const adapter = new StochasticSesIterationExecutor(
            { execute } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            config,
        );
        const controller = new AbortController();

        await expect(adapter.generateCandidate(context, controller.signal)).resolves.toEqual({
            summary: 'Add graph-aware retrieval',
            content: 'Rank results using graph neighborhood context.',
            score: 0.88,
            tags: ['retrieval', 'graph'],
        });

        expect(execute).toHaveBeenCalledTimes(1);
        const request = execute.mock.calls[0][0];
        expect(request.provider).toBe('openai');
        expect(request.model).toBe('model-a');
        expect(request.signal).toBe(controller.signal);
        expect(request.requestsPerMinute).toBe(30);
        expect(request.tokensPerMinute).toBe(20_000);
        expect(request.estimatedTokens).toBeGreaterThan(config.maxTokens);
        expect(request.options).toMatchObject({
            temperature: 0.4,
            topP: 0.9,
            maxTokens: 700,
            priority: 'low',
            cacheScope: { sessionId: 'ses-session-1', role: 'stochastic-exclusion-search' },
        });
        const payload = JSON.parse(request.messages[1].content);
        expect(payload).toMatchObject({
            question: config.question,
            step: 2,
            attempt: 1,
            excludedFingerprints: ['local|vector|index'],
            lastRejectionReason: 'duplicate_similarity:0.91',
        });
        expect(payload.acceptedHistory).toHaveLength(1);
        expect(payload.referenceItems).toMatchObject([{
            sourceKind: 'role-experiment', itemId: 'role-run-1', status: 'pending', score: 0.76,
        }]);
    });

    it('keeps provider-specific Anthropic sampling options compatible', async () => {
        const execute = vi.fn().mockResolvedValue({
            content: '{"summary":"One","content":"A distinct candidate","score":0.7}',
            latency: 1,
            tokens: 10,
        });
        const adapter = new StochasticSesIterationExecutor(
            { execute } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            { ...config, provider: 'anthropic' },
        );
        await adapter.generateCandidate({ ...context, acceptedHistory: [], excludedFingerprints: [] });
        expect(execute.mock.calls[0][0].options).not.toHaveProperty('temperature');
        expect(execute.mock.calls[0][0].options).toMatchObject({ topP: 0.9 });
    });

    it('rejects malformed candidate JSON and invalid scores', async () => {
        const malformed = vi.fn().mockResolvedValue({ content: 'no JSON here' });
        const adapter = new StochasticSesIterationExecutor(
            { execute: malformed } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            config,
        );
        await expect(adapter.generateCandidate(context)).rejects.toThrow('JSON candidate');

        const invalidScore = vi.fn().mockResolvedValue({
            content: '{"summary":"One","content":"Candidate content","score":1.5}',
        });
        const invalidAdapter = new StochasticSesIterationExecutor(
            { execute: invalidScore } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            config,
        );
        await expect(invalidAdapter.generateCandidate(context)).rejects.toThrow('between 0 and 1');
    });

    it('does not reserve provider capacity after cancellation', async () => {
        const execute = vi.fn();
        const adapter = new StochasticSesIterationExecutor(
            { execute } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            config,
        );
        const controller = new AbortController();
        controller.abort();
        await expect(adapter.generateCandidate(context, controller.signal)).rejects.toMatchObject({
            name: 'AbortError',
        });
        expect(execute).not.toHaveBeenCalled();
    });

    it('validates provider and generation limits at construction', () => {
        const execute = vi.fn();
        expect(() => new StochasticSesIterationExecutor(
            { execute } as unknown as Pick<StochasticRunExecutor, 'execute'>,
            { ...config, tokensPerMinute: 0 },
        )).toThrow('tokensPerMinute');
    });
});
