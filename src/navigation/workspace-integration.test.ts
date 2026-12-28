import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';
import { workspaceNavEn, workspaceNavRu } from '../i18n/translations/workspaces';
import { buildSidebarWorkspaces } from './sidebar-workspaces';
import { NAVIGATION_PLACEMENTS } from './workspace-placements';

const EXPECTED_WORKSPACES = [
    'workspace',
    'cognitive-lab',
    'agents',
    'knowledge',
    'engineering',
    'administration',
] as const;

describe('main navigation workspace integration', () => {
    it('exposes all six translated workspaces in stable order', () => {
        const workspaces = buildSidebarWorkspaces(NAV_SECTIONS, NAV_SECTIONS);
        expect(workspaces.map((workspace) => workspace.id)).toEqual(EXPECTED_WORKSPACES);
        for (const id of EXPECTED_WORKSPACES) {
            expect(workspaceNavEn[`navigation.workspace.${id}`]).toBeTruthy();
            expect(workspaceNavRu[`navigation.workspace.${id}`]).toBeTruthy();
        }
    });

    it('covers every canonical route exactly once across the workspace tabs', () => {
        const canonicalIds = NAV_SECTIONS.flatMap((section) => section.items.map((item) => item.id));
        const visibleIds = buildSidebarWorkspaces(NAV_SECTIONS, NAV_SECTIONS)
            .flatMap((workspace) => workspace.sections.flatMap((section) => section.items.map((item) => item.id)));
        expect(new Set(visibleIds).size).toBe(visibleIds.length);
        expect([...visibleIds].sort()).toEqual([...canonicalIds].sort());
    });

    it('keeps the six-workspace, 28-tab information architecture stable', () => {
        expect(new Set(NAVIGATION_PLACEMENTS.map((placement) => placement.workspaceId)).size).toBe(6);
        expect(NAVIGATION_PLACEMENTS).toHaveLength(28);
        for (const placement of NAVIGATION_PLACEMENTS) {
            expect(workspaceNavEn[`navigation.tab.${placement.tabId}`]).toBeTruthy();
            expect(workspaceNavRu[`navigation.tab.${placement.tabId}`]).toBeTruthy();
        }
    });
});
