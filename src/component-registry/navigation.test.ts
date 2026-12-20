import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';

describe('Component Registry navigation integration', () => {
    it('creates one navigation entry per registered passport', () => {
        const section = NAV_SECTIONS.find((item) => item.id === 'section-component-passports');

        expect(section).toBeDefined();
        expect(section?.items).toHaveLength(7);
        expect(section?.items.every((item) => item.status === 'live')).toBe(true);
        expect(section?.items.map((item) => item.componentId)).toEqual([
            'stochastic-exclusion-search',
            'role-stochastic-search',
            'concept-blending',
            'knowledge-gap-discovery',
            'enriched-knowledge',
            'topic-research-system',
            'agent-presence-system',
        ]);
    });

    it('gives each passport a unique route and preserves the source component ID', () => {
        const items = NAV_SECTIONS.find((item) => item.id === 'section-component-passports')?.items ?? [];
        const paths = items.map((item) => item.path);

        expect(new Set(paths).size).toBe(items.length);
        for (const item of items) {
            expect(item.componentId).toBeTruthy();
            expect(item.path).toBe(`/components/${item.componentId}`);
        }
    });
});
