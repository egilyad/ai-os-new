import { describe, expect, it } from 'vitest';
import { buildGeminiApiUrl } from './gemini-cache-service';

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
