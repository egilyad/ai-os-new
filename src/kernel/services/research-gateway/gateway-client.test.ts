import { describe, expect, it, vi } from 'vitest';
import { ResearchGatewayClient } from './gateway-client';

const source = {
    id: 'source-1',
    title: 'Example documentation',
    url: 'https://example.com/docs',
    snippet: 'A short excerpt.',
    category: 'web',
    sourceType: 'duckduckgo',
    relevanceScore: 0.9,
    timestamp: 1_798_560_000,
    provider: 'exa',
    fetchedAt: '2026-12-29T18:00:00.000Z',
    evidenceId: 'evidence-1',
};

function envelope(operation: string, items: unknown[] = [source]) {
    return {
        schemaVersion: '1.0',
        requestId: 'request-1',
        ok: true,
        operation,
        items,
        providers: [{ id: 'exa', status: 'success', resultCount: items.length }],
        meta: { total: items.length, durationMs: 12, cached: false },
        error: null,
    };
}

describe('ResearchGatewayClient', () => {
    it('does not call the network when no gateway credential is configured', async () => {
        const fetchImpl = vi.fn();
        const client = new ResearchGatewayClient({
            baseUrl: 'https://gateway.example.com',
            getAccessToken: async () => null,
            fetchImpl,
        });

        const result = await client.search({ query: 'test' });

        expect(result.ok).toBe(false);
        expect(result.error?.code).toBe('NEED_SETUP');
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('sends authenticated search requests and validates returned source items', async () => {
        const fetchImpl = vi.fn().mockResolvedValue(
            new Response(JSON.stringify(envelope('search')), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        const client = new ResearchGatewayClient({
            baseUrl: 'https://gateway.example.com/',
            getAccessToken: async () => 'short-lived-token',
            fetchImpl,
        });

        const result = await client.search({ query: 'cloudflare agents', limit: 5 });

        expect(result.ok).toBe(true);
        expect(result.items).toHaveLength(1);
        expect(result.items[0]?.provider).toBe('exa');
        expect(fetchImpl).toHaveBeenCalledWith(
            'https://gateway.example.com/research/search',
            expect.objectContaining({
                method: 'POST',
                headers: expect.objectContaining({
                    Authorization: 'Bearer short-lived-token',
                }),
                body: JSON.stringify({ query: 'cloudflare agents', limit: 5 }),
            }),
        );
    });

    it('rejects malformed upstream envelopes instead of trusting their data', async () => {
        const fetchImpl = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ ok: true, items: [{ title: 'untrusted' }] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        const client = new ResearchGatewayClient({
            baseUrl: 'https://gateway.example.com',
            getAccessToken: async () => 'token',
            fetchImpl,
        });

        const result = await client.search({ query: 'test' });

        expect(result.ok).toBe(false);
        expect(result.error?.code).toBe('UPSTREAM_BROKEN');
        expect(result.items).toEqual([]);
    });

    it('propagates caller cancellation to fetch', async () => {
        const controller = new AbortController();
        controller.abort();
        const fetchImpl = vi.fn();
        const client = new ResearchGatewayClient({
            baseUrl: 'https://gateway.example.com',
            getAccessToken: async () => 'token',
            fetchImpl,
        });

        await expect(client.search({ query: 'test' }, controller.signal)).rejects.toBeDefined();
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('encodes evidence identifiers in the request path', async () => {
        const fetchImpl = vi.fn().mockResolvedValue(
            new Response(JSON.stringify(envelope('evidence', [{
                id: 'a/b',
                requestId: 'request-1',
                url: 'https://example.com/docs',
                title: 'Example',
                excerpt: 'Evidence excerpt',
                provider: 'jina',
                capturedAt: '2026-12-29T18:00:00.000Z',
                expiresAt: '2026-12-30T18:00:00.000Z',
            }])), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }),
        );
        const client = new ResearchGatewayClient({
            baseUrl: 'https://gateway.example.com',
            getAccessToken: async () => 'token',
            fetchImpl,
        });

        const result = await client.getEvidence('a/b');

        expect(result.ok).toBe(true);
        expect(fetchImpl).toHaveBeenCalledWith(
            'https://gateway.example.com/research/evidence/a%2Fb',
            expect.objectContaining({ method: 'GET' }),
        );
    });

    it('rejects non-HTTPS remote gateway URLs', () => {
        expect(() => new ResearchGatewayClient({
            baseUrl: 'http://gateway.example.com',
            getAccessToken: async () => 'token',
        })).toThrow(/HTTPS/);
    });
});
