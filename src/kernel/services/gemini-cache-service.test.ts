import { describe, expect, it, vi } from 'vitest';
import { buildGeminiApiUrl, GeminiCacheService } from './gemini-cache-service';

describe('buildGeminiApiUrl', () => {
    it('adds one v1beta segment for direct Gemini API requests', () => {
        expect(
            buildGeminiApiUrl(
                '/models?pageSize=50',
                'https://generativelanguage.googleapis.com/v1beta',
            ),
        ).toBe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=50');
    });

    it('adds v1beta after the local proxy prefix', () => {
        expect(buildGeminiApiUrl('models?pageSize=50', 'http://localhost:5173/proxy/gemini')).toBe(
            'http://localhost:5173/proxy/gemini/v1beta/models?pageSize=50',
        );
    });

    it('does not duplicate v1beta when it is already present in the resource path', () => {
        expect(
            buildGeminiApiUrl(
                '/v1beta/models?pageSize=50',
                'https://generativelanguage.googleapis.com',
            ),
        ).toBe('https://generativelanguage.googleapis.com/v1beta/models?pageSize=50');
    });
});


describe('GeminiCacheService Free Tier policy', () => {
    it('creates a local cache without attempting remote context caching', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        try {
            const service = new GeminiCacheService();
            const cached = await service.create({
                systemPrompt: 'local system prompt',
                model: 'gemini-3.8-flash',
            });
            expect(cached.id).toMatch(/^local-/);
            expect(fetchSpy).not.toHaveBeenCalled();
        } finally {
            fetchSpy.mockRestore();
        }
    });
});
