import { describe, expect, it, vi } from 'vitest';
import type { ResearchSource } from '../contracts/research-engine';
import { searchSources } from './research-algorithms';

const localSource: ResearchSource = {
    id: 'local-1',
    title: 'Local result',
    url: 'https://local.example.test/result',
    snippet: 'Local adapter result.',
    category: 'web',
    sourceType: 'duckduckgo',
    relevanceScore: 0.7,
    timestamp: 1,
};

const gatewaySource: ResearchSource = {
    id: 'gateway-1',
    title: 'Gateway result',
    url: 'https://gateway.example.test/result',
    snippet: 'Cloud gateway result.',
    category: 'web',
    sourceType: 'wikipedia',
    relevanceScore: 0.9,
    timestamp: 2,
};

function makeRegistry() {
    return {
        searchAll: vi.fn(async () => new Map([['duckduckgo', [localSource]]])),
        getAllAdapters: vi.fn(() => []),
        getConfig: vi.fn(() => ({ apiKeys: {}, enabledSources: [], rateLimits: {} })),
    } as unknown as Parameters<typeof searchSources>[1];
}

describe('Research Engine optional gateway search', () => {
    it('merges cloud results with local adapter results', async () => {
        const registry = makeRegistry();
        const gatewaySearch = vi.fn(async () => [gatewaySource]);

        const results = await searchSources('test query', registry, undefined, gatewaySearch);

        expect(results.map((source) => source.id)).toEqual(['gateway-1', 'local-1']);
        expect(registry.searchAll).toHaveBeenCalledWith('test query', undefined, undefined);
        expect(gatewaySearch).toHaveBeenCalledWith('test query', undefined);
    });

    it('keeps local results when the optional gateway fails', async () => {
        const registry = makeRegistry();
        const gatewaySearch = vi.fn(async () => {
            throw new Error('gateway offline');
        });

        const results = await searchSources('test query', registry, undefined, gatewaySearch);

        expect(results.map((source) => source.id)).toEqual(['local-1']);
    });

    it('propagates caller cancellation instead of swallowing it as a gateway outage', async () => {
        const registry = makeRegistry();
        const controller = new AbortController();
        const gatewaySearch = vi.fn(async () => {
            controller.abort(new DOMException('Cancelled', 'AbortError'));
            throw new Error('request aborted');
        });

        await expect(
            searchSources('test query', registry, controller.signal, gatewaySearch),
        ).rejects.toMatchObject({ name: 'AbortError' });
    });

    it('does not call the gateway after local cancellation', async () => {
        const registry = makeRegistry();
        const controller = new AbortController();
        controller.abort();
        const gatewaySearch = vi.fn(async () => [gatewaySource]);

        await expect(
            searchSources('test query', registry, controller.signal, gatewaySearch),
        ).rejects.toBeDefined();
        expect(gatewaySearch).not.toHaveBeenCalled();
    });
});
