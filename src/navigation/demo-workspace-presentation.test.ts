import { describe, expect, it } from 'vitest';
import { buildDemoNavigation } from './demo-navigation';
import { DEMO_WORKSPACE_PRESENTATION, getDemoTabDescription, getDemoWorkspacePresentation, validateDemoWorkspacePresentation } from './demo-workspace-presentation';

describe('public Demo workspace and tab presentation', () => {
    const navigation = buildDemoNavigation();

    it('provides reviewed labels and descriptions for all six workspaces', () => {
        expect(Object.keys(DEMO_WORKSPACE_PRESENTATION)).toEqual(['workspace', 'cognitive-lab', 'agents', 'knowledge', 'engineering', 'administration']);
        for (const workspace of navigation) {
            const value = getDemoWorkspacePresentation(workspace.id);
            expect(value.label.trim().length).toBeGreaterThan(0);
            expect(value.description.length).toBeGreaterThan(40);
        }
    });

    it('provides a meaningful description for every navigation tab', () => {
        const tabs = navigation.flatMap((workspace) => workspace.tabs.map((tab) => ({ workspaceId: workspace.id, tabId: tab.id })));
        expect(tabs).toHaveLength(28);
        for (const tab of tabs) expect(getDemoTabDescription(tab.workspaceId, tab.tabId).length).toBeGreaterThan(35);
        expect(validateDemoWorkspacePresentation(navigation)).toEqual([]);
    });

    it('uses a conservative fallback for future unreviewed tabs', () => {
        expect(getDemoTabDescription('future', 'unknown')).toContain('informational previews');
    });
});
