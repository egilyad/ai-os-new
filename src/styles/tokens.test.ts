import { describe, expect, it } from 'vitest';
import { cssVar, tokens } from './tokens';

describe('CSS design token references', () => {
    it('normalizes names to valid CSS custom properties', () => {
        expect(cssVar('surface')).toBe('var(--surface)');
        expect(cssVar('--surface')).toBe('var(--surface)');
        expect(cssVar('slate-50')).toMatch(/^var\\(--[a-z0-9-]+\\)$/);
    });

    it('uses valid custom property references for the exported token map', () => {
        expect(tokens.surface).toBe('var(--surface)');
        expect(tokens.slate[50]).toBe('var(--slate-50)');
        expect(tokens.accent).toBe('var(--accent)');
    });
});
