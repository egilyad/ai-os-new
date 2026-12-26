import { describe, expect, it, vi } from 'vitest';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';
import { ConceptBlendingLlmAdapter } from './concept-blending-llm-adapter';

function executorWith(content: string) {
    const execute = vi.fn(async (_input: unknown) => ({ content, latency: 1, tokens: 10 }));
    return {
        execute,
        port: { execute } as unknown as Pick<StochasticRunExecutor, 'execute'>,
    };
}

describe('ConceptBlendingLlmAdapter', () => {
    it('makes one structured provider call for a phase and validates candidates', async () => {
        const payload = {
            content: 'Projection analysis',
            structuredData: { sharedDimensions: ['feedback', 'time'] },
            candidates: [{
                id: 'blend-1', title: 'Adaptive Memory', summary: 'Combines decay and graph lineage.',
                noveltyScore: 0.9, feasibilityScore: 0.8, coherenceScore: 0.85, risks: ['tuning'],
            }],
        };
        const mock = executorWith(JSON.stringify(payload));
        const adapter = new ConceptBlendingLlmAdapter(mock.port);
        const result = await adapter.runPhase({
            phase: 'projection', goal: 'Improve memory', inputConcepts: ['Ebbinghaus decay', 'Git DAG'],
            previousOutputs: [], providerId: 'openai', modelId: 'gpt-test',
        });
        expect(mock.execute).toHaveBeenCalledTimes(1);
        const call = mock.execute.mock.calls[0]?.[0] as { provider: string; model: string; options: { cacheScope: { agentId: string; role: string } } };
        expect(call).toMatchObject({
            provider: 'openai', model: 'gpt-test',
            options: { cacheScope: { agentId: 'concept-blending', role: 'projection' } },
        });
        const messages = (mock.execute.mock.calls[0]?.[0] as { messages: Array<{ content: string }> }).messages;
        expect(messages[0]?.content).toContain('untrusted reference data');
        expect(result.content).toBe('Projection analysis');
        expect(result.candidates?.[0]?.noveltyScore).toBe(0.9);
    });

    it('requires a provider/model and rejects invalid structured output', async () => {
        const mock = executorWith('not json');
        const adapter = new ConceptBlendingLlmAdapter(mock.port);
        await expect(adapter.runPhase({
            phase: 'input_space', goal: 'g', inputConcepts: ['A', 'B'], previousOutputs: [],
        })).rejects.toThrow('explicit provider and model');
        await expect(adapter.runPhase({
            phase: 'input_space', goal: 'g', inputConcepts: ['A', 'B'], previousOutputs: [],
            providerId: 'openai', modelId: 'gpt-test',
        })).rejects.toThrow('invalid JSON');
    });

    it('rejects candidate scores outside the normalized range', async () => {
        const mock = executorWith(JSON.stringify({
            content: 'done',
            candidates: [{
                id: 'bad', title: 'Bad', summary: 'Bad score', noveltyScore: 1.4,
                feasibilityScore: 0.5, coherenceScore: 0.5, risks: [],
            }],
        }));
        const adapter = new ConceptBlendingLlmAdapter(mock.port);
        await expect(adapter.runPhase({
            phase: 'elaboration', goal: 'g', inputConcepts: ['A', 'B'], previousOutputs: [],
            providerId: 'openai', modelId: 'gpt-test',
        })).rejects.toThrow('invalid noveltyScore');
    });
    it('rejects duplicate candidate identities', async () => {
        const candidate = { id: 'same', title: 'Blend', summary: 'Summary', noveltyScore: 0.5, feasibilityScore: 0.5, coherenceScore: 0.5, risks: [] };
        const mock = executorWith(JSON.stringify({ content: 'done', candidates: [candidate, candidate] }));
        const adapter = new ConceptBlendingLlmAdapter(mock.port);
        await expect(adapter.runPhase({
            phase: 'elaboration', goal: 'g', inputConcepts: ['A', 'B'], previousOutputs: [],
            providerId: 'openai', modelId: 'gpt-test',
        })).rejects.toThrow('duplicate candidate IDs');
    });
});
