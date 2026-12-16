import { describe, expect, it } from 'vitest';
import { GeminiRequestBuilder } from './gemini-request-builder';

describe('GeminiRequestBuilder sampling parameters', () => {
    it('forwards top-p into generationConfig', () => {
        const body = GeminiRequestBuilder.build([{ role: 'user', content: 'Question' }], {
            topP: 0.93,
        });
        expect(body.generationConfig?.topP).toBe(0.93);
    });
});
