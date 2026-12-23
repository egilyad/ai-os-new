import { describe, expect, it } from 'vitest';
import { cssVar, tokens } from './tokens';

describe('CSS design token references', () => {
    it('normalizes names to valid CSS custom properties', () => {
        expect(cssVar('surface')).toBe('var(--surface)');
        expect(cssVar('--surface')).toBe('var(--surface)');
        expect(cssVar('slate-50')).toMatch(/^var\(--[a-z0-9-]+\)$/);
    });

    it('exposes the warm paper palette through semantic CSS tokens', () => {
        expect(tokens.paper).toBe('var(--paper)');
        expect(tokens.cream).toBe('var(--cream)');
        expect(tokens.graphite).toBe('var(--graphite)');
        expect(tokens.terracotta).toBe('var(--terracotta)');
        expect(tokens.terracottaStrong).toBe('var(--terracotta-strong)');
    });

    it('uses valid custom property references for the exported token map', () => {
        expect(tokens.surface).toBe('var(--surface)');
        expect(tokens.slate[50]).toBe('var(--slate-50)');
        expect(tokens.accent).toBe('var(--accent)');
        expect(tokens.onAccent).toBe('var(--on-accent)');
    });
});
