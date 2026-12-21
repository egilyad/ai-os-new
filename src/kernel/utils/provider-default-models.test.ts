import { describe, expect, it } from 'vitest';
import {
    PROVIDER_DEFAULT_MODELS,
    GEMINI_MODEL_CONFIG,
    GEMINI_FREE_TEXT_MODELS,
    GEMINI_FREE_TIER_ONLY,
    FREE_TIER_ROUTING_PROVIDERS,
    PROVIDER_PREFERRED_MODELS,
    PROVIDER_DISPLAY_NAMES,
} from './provider-default-models';

describe('provider-default-models', () => {
    it('defines default models for core providers', () => {
        expect(PROVIDER_DEFAULT_MODELS.gemini).toBeDefined();
        expect(PROVIDER_DEFAULT_MODELS.groq).toBeDefined();
        expect(PROVIDER_DEFAULT_MODELS.openrouter).toBeDefined();
        expect(PROVIDER_DEFAULT_MODELS.nvidia).toBeDefined();
    });

    it('preferred models are non-empty arrays', () => {
        for (const v of Object.values(PROVIDER_PREFERRED_MODELS)) {
            expect(Array.isArray(v)).toBe(true);
            expect(v.length).toBeGreaterThan(0);
        }
    });

    it('display names are non-empty strings', () => {
        for (const v of Object.values(PROVIDER_DISPLAY_NAMES)) {
            expect(typeof v).toBe('string');
            expect(v.length).toBeGreaterThan(0);
        }
    });
});


describe('Gemini capability model configuration', () => {
    it('keeps paid-only Gemini features blocked by default', () => {
        expect(GEMINI_FREE_TIER_ONLY).toBe(true);
        expect(FREE_TIER_ROUTING_PROVIDERS).toEqual(['gemini', 'groq']);
    });

    it('uses the Free Tier text default and ordered fallbacks', () => {
        expect(GEMINI_MODEL_CONFIG.chat).toBe('gemini-3.8-flash');
        expect(GEMINI_MODEL_CONFIG.chatFallbacks).toEqual([
            'gemini-3.5-flash-lite',
            'gemini-3.1-flash-lite',
        ]);
        expect(PROVIDER_DEFAULT_MODELS.gemini).toBe(GEMINI_MODEL_CONFIG.chat);
        expect(GEMINI_FREE_TEXT_MODELS).toEqual([
            GEMINI_MODEL_CONFIG.chat,
            ...GEMINI_MODEL_CONFIG.chatFallbacks,
            'gemini-3.6-flash',
        ]);
    });

    it('keeps specialized capability migrations explicit and separate', () => {
        expect(GEMINI_MODEL_CONFIG.embedding).toBe('gemini-embedding-2');
        expect(GEMINI_MODEL_CONFIG.imageGenerationNext).toBe('gemini-nano-banana-3');
        expect(GEMINI_MODEL_CONFIG.computerUse).toBe('gemini-3.5-flash');
    });
});
