import { describe, expect, it } from 'vitest';
import { DEMO_COMPONENT_CATALOG } from './demo-component-catalog';

describe('public Demo component catalog', () => {
    it('contains the eight reviewed public component summaries', () => {
        expect(DEMO_COMPONENT_CATALOG).toHaveLength(8);
        expect(DEMO_COMPONENT_CATALOG.map((item) => item.id)).toEqual([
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

    it('contains only the explicit public projection fields', () => {
        for (const item of DEMO_COMPONENT_CATALOG) {
            expect(Object.keys(item).sort()).toEqual(['category', 'id', 'lifecycle', 'name', 'statuses', 'summary']);
            expect(Object.keys(item.statuses).sort()).toEqual(['documentation', 'implementation', 'menu', 'repositoryAudit']);
            expect(JSON.stringify(item)).not.toMatch(/gmail|attachment|api.?key|token|private|src\//i);
        }
    });

    it('does not overstate implementation readiness', () => {
        const incomplete = DEMO_COMPONENT_CATALOG.filter((item) => item.statuses.implementation === 'partially-implemented');
        expect(incomplete).toHaveLength(7);
        expect(DEMO_COMPONENT_CATALOG.find((item) => item.id === 'ai-graph-builder')?.statuses.implementation).toBe('implemented');
    });
});
