import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderCapacityGate } from './provider-capacity-gate';

const request = {
    provider: 'openai',
    model: 'model-a',
    estimatedTokens: 20,
    requestsPerMinute: 1,
    tokensPerMinute: 100,
};

describe('ProviderCapacityGate', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('shares RPM reservations across independent callers', async () => {
        vi.useFakeTimers();
        const gate = new ProviderCapacityGate();
        const firstController = new AbortController();
        const secondController = new AbortController();

        await gate.reserve(request, firstController.signal);

        let secondReserved = false;
        const second = gate.reserve(request, secondController.signal).then(() => {
            secondReserved = true;
        });
        await Promise.resolve();
        expect(secondReserved).toBe(false);

        await vi.advanceTimersByTimeAsync(60000);
        await second;
        expect(secondReserved).toBe(true);
    });

    it('shares TPM reservations and rejects a request larger than the limit', async () => {
        vi.useFakeTimers();
        const gate = new ProviderCapacityGate();
        const controller = new AbortController();

        await gate.reserve(
            { ...request, requestsPerMinute: 10, estimatedTokens: 60 },
            controller.signal,
        );
        let secondReserved = false;
        const second = gate
            .reserve({ ...request, requestsPerMinute: 10, estimatedTokens: 50 }, controller.signal)
            .then(() => {
                secondReserved = true;
            });
        await Promise.resolve();
        expect(secondReserved).toBe(false);

        await vi.advanceTimersByTimeAsync(60000);
        await second;
        expect(secondReserved).toBe(true);

        await expect(
            gate.reserve({ ...request, estimatedTokens: 101 }, controller.signal),
        ).rejects.toThrow('exceeds the configured TPM limit');
    });

    it('aborts a caller waiting for provider capacity', async () => {
        vi.useFakeTimers();
        const gate = new ProviderCapacityGate();
        const first = new AbortController();
        const waiting = new AbortController();

        await gate.reserve(request, first.signal);
        const pending = gate.reserve(request, waiting.signal);
        await Promise.resolve();
        waiting.abort();

        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    });

    it('isolates windows by provider and model', async () => {
        const gate = new ProviderCapacityGate();
        const controller = new AbortController();

        await gate.reserve(request, controller.signal);
        await expect(
            gate.reserve({ ...request, model: 'model-b' }, controller.signal),
        ).resolves.toBeUndefined();
    });
});
