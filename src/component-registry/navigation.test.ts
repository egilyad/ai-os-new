import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';
import { listComponentPassports } from './selectors';

describe('Component Registry navigation integration', () => {
    it('creates one navigation entry per registered passport', () => {
        const section = NAV_SECTIONS.find((item) => item.id === 'section-component-passports');

        expect(section).toBeDefined();
        expect(section?.items).toHaveLength(8);
        expect(section?.items.every((item) => item.status === 'live')).toBe(true);
        expect(section?.items.map((item) => item.componentId)).toEqual([
            'stochastic-exclusion-search',
            'role-stochastic-search',
            'concept-blending',
            'knowledge-gap-discovery',
            'enriched-knowledge',
            'topic-research-system',
            'agent-presence-system',
            'ai-graph-builder',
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


  it('uses each passport name as its visible sidebar label', () => {
    const section = NAV_SECTIONS.find((item) => item.id === 'section-component-passports');
    const passports = listComponentPassports();

    expect(section?.items.map((item) => item.label)).toEqual(passports.map((passport) => passport.name));
    expect(section?.items.every((item) => item.lazy === true)).toBe(true);
  });

  it('does not collide with any existing sidebar route or navigation ID', () => {
    const allItems = NAV_SECTIONS.flatMap((section) => section.items);
    const ids = allItems.map((item) => item.id);
    const paths = allItems.map((item) => item.path ?? `/${item.id}`);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
  });


describe('AI Graph Builder Knowledge navigation', () => {
    it('exposes the real graph builder panel beside Knowledge in the primary navigation', () => {
        const section = NAV_SECTIONS.find((item) => item.id === 'section-dashboard');
        const item = section?.items.find((entry) => entry.id === 'ai-graph-builder');

        expect(item).toMatchObject({
            id: 'ai-graph-builder',
            labelKey: 'nav.ai_graph_builder',
            lazy: true,
        });
    });
});
