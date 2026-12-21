import { describe, expect, it } from 'vitest';
import { cssVar, tokens } from './tokens';

describe('CSS design token references', () => {
    it('normalizes names to valid CSS custom properties', () => {
        expect(cssVar('surface')).toBe('var(--surface)');
        expect(cssVar('--surface')).toBe('var(--surface)');
    });

    it('uses valid custom property references for the exported token map', () => {
        expect(tokens.surface).toBe('var(--surface)');
        expect(tokens.slate[50]).toBe('var(--slate-50)');
        expect(Object.values(tokens).every((value) => {
            if (typeof value === 'string') return /^var\\(--[a-z0-9-]+\\)$/.test(value);
            return Object.values(value).every((entry) => /^var\\(--[a-z0-9-]+\\)$/.test(entry));
        })).toBe(true);
    });
});
