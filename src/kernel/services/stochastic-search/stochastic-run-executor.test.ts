import { describe, expect, it, vi } from 'vitest';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import { ProviderCapacityGate } from './provider-capacity-gate';
import { StochasticRunExecutor } from './stochastic-run-executor';

describe('StochasticRunExecutor', () => {
    it('reserves shared capacity and forwards dynamic messages and frozen provider settings', async () => {
        const chat = vi.fn<ILLMClientService['chat']>(async () => ({
            content: 'result',
            latency: 12,
            tokens: 9,
        }));
        const reserve = vi.fn(async () => undefined);
        const gate = { reserve } as unknown as ProviderCapacityGate;
        const executor = new StochasticRunExecutor(
            { chat } as unknown as ILLMClientService,
            gate,
        );
        const controller = new AbortController();
        const messages = [
            { role: 'system' as const, content: 'Agent + selected role instruction' },
            { role: 'user' as const, content: 'Original query' },
        ];

        const response = await executor.execute({
            messages,
            provider: 'openai',
            model: 'model-x',
            estimatedTokens: 120,
            requestsPerMinute: 12,
            tokensPerMinute: 12000,
            signal: controller.signal,
            options: {
                temperature: 0.2,
                topP: 0.9,
                maxTokens: 500,
                cacheScope: { sessionId: 'run-1', role: 'role-stochastic-search' },
            },
        });

        expect(reserve).toHaveBeenCalledWith(
            {
                provider: 'openai',
                model: 'model-x',
                estimatedTokens: 120,
                requestsPerMinute: 12,
                tokensPerMinute: 12000,
            },
            controller.signal,
        );
        expect(chat).toHaveBeenCalledWith(messages, {
            provider: 'openai',
            model: 'model-x',
            signal: controller.signal,
            temperature: 0.2,
            topP: 0.9,
            maxTokens: 500,
            cacheScope: { sessionId: 'run-1', role: 'role-stochastic-search' },
        });
        expect(response.content).toBe('result');
    });

    it('does not call the provider when capacity reservation fails', async () => {
        const chat = vi.fn<ILLMClientService['chat']>();
        const gate = {
            reserve: vi.fn(async () => {
                throw new DOMException('aborted', 'AbortError');
            }),
        } as unknown as ProviderCapacityGate;
        const executor = new StochasticRunExecutor(
            { chat } as unknown as ILLMClientService,
            gate,
        );

        await expect(
            executor.execute({
                messages: [{ role: 'user', content: 'query' }],
                provider: 'openai',
                model: 'model-x',
                estimatedTokens: 100,
                requestsPerMinute: 10,
                tokensPerMinute: 1000,
                signal: new AbortController().signal,
            }),
        ).rejects.toMatchObject({ name: 'AbortError' });
        expect(chat).not.toHaveBeenCalled();
    });

    it('converts provider response errors into rejected executions', async () => {
        const chat = vi.fn<ILLMClientService['chat']>(async () => ({
            content: '',
            latency: 1,
            tokens: 0,
            error: 'provider unavailable',
        }));
        const executor = new StochasticRunExecutor(
            { chat } as unknown as ILLMClientService,
            new ProviderCapacityGate(),
        );

        await expect(
            executor.execute({
                messages: [{ role: 'user', content: 'query' }],
                provider: 'openai',
                model: 'model-x',
                estimatedTokens: 10,
                requestsPerMinute: 10,
                tokensPerMinute: 1000,
                signal: new AbortController().signal,
            }),
        ).rejects.toThrow('provider unavailable');
    });
});
