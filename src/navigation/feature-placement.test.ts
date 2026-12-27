import { describe, expect, it } from 'vitest';
import { NAVIGATION_PLACEMENTS } from './workspace-placements';
import { getFeaturePlacement, validateFeaturePlacements } from './feature-placement';

describe('approved navigation placement snapshot', () => {
    it('has six workspaces, 28 tabs and 281 unique features', () => {
        expect(new Set(NAVIGATION_PLACEMENTS.map(t => t.workspaceId)).size).toBe(6);
        expect(NAVIGATION_PLACEMENTS).toHaveLength(28);
        expect(NAVIGATION_PLACEMENTS.flatMap(t => t.features)).toHaveLength(281);
        expect(validateFeaturePlacements(NAVIGATION_PLACEMENTS)).toEqual([]);
    });
    it('preserves the workspace counts from Pass 47', () => {
        const counts: Record<string, number> = {};
        for (const tab of NAVIGATION_PLACEMENTS) {
            counts[tab.workspaceId] = (counts[tab.workspaceId] ?? 0) + tab.features.length;
        }
        expect(counts).toEqual({ workspace: 32, 'cognitive-lab': 131, agents: 24,
            knowledge: 18, engineering: 32, administration: 44 });
    });
    it('keeps generated techniques inside the library', () => {
        const techniques = NAVIGATION_PLACEMENTS.flatMap(t => t.features.filter(f => f.kind === 'generated-technique'));
        expect(techniques).toHaveLength(58);
        for (const feature of techniques) {
            expect(getFeaturePlacement(feature.id)).toMatchObject({ workspaceId: 'cognitive-lab', tabId: 'techniques' });
        }
    });
    it('keeps passport identity separate and handles unknown features', () => {
        expect(NAVIGATION_PLACEMENTS.flatMap(t => t.features).filter(f => f.kind === 'component-passport')).toHaveLength(1);
        expect(getFeaturePlacement('not-a-known-feature')).toBeUndefined();
        expect(getFeaturePlacement('dashboard')).toMatchObject({ workspaceId: 'workspace', tabId: 'home' });
    });
    it('reports duplicate features and misplaced techniques', () => {
        const feature = { id: 'x', kind: 'generated-technique' as const, path: '/x' };
        const tab = { workspaceId: 'workspace', tabId: 'home', label: 'Home', features: [feature, feature] };
        expect(validateFeaturePlacements([tab, tab])).toContain('duplicate-feature:x');
        expect(validateFeaturePlacements([tab])).toContain('misplaced-technique:x');
    });
});
