import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';
import { getNavigationItemPath } from './get-navigation-item-path';
import { getMobileNavigationItems, MOBILE_NAVIGATION_SHORTCUT_IDS } from './mobile-navigation-shortcuts';
import { buildSidebarWorkspaces } from './sidebar-workspaces';
import { FEATURE_FLAGS } from '../kernel/contracts/feature-flags';

describe('mobile navigation shortcuts', () => {
    it('resolves every curated shortcut exactly once from the canonical registry in declared order', () => {
        const items = getMobileNavigationItems(NAV_SECTIONS, {});
        expect(items.map((item) => item.id)).toEqual(MOBILE_NAVIGATION_SHORTCUT_IDS);
        expect(new Set(items.map((item) => item.id)).size).toBe(MOBILE_NAVIGATION_SHORTCUT_IDS.length);
    });

    it('uses canonical route destinations, including the dashboard root', () => {
        const items = getMobileNavigationItems(NAV_SECTIONS, {});
        expect(items.map(getNavigationItemPath)).toEqual([
            '/',
            '/agents',
            '/tasks',
            '/chat-sessions',
            '/chat',
        ]);
    });

    it('omits shortcuts whose feature flags are disabled without changing the remaining order', () => {
        const flaggedSections = NAV_SECTIONS.map((section) => ({
            ...section,
            items: section.items.map((item) => item.id === 'tasks'
                ? { ...item, featureFlag: FEATURE_FLAGS.EXPERIMENTAL_VISUALS }
                : item),
        }));
        expect(getMobileNavigationItems(flaggedSections, { experimental: false }).map((item) => item.id))
            .toEqual(['dashboard', 'agents', 'chat-sessions', 'chat']);
        expect(getMobileNavigationItems(flaggedSections, { experimental: true }).map((item) => item.id))
            .toEqual(MOBILE_NAVIGATION_SHORTCUT_IDS);
    });

    it('keeps every mobile shortcut available in the complete workspace navigation', () => {
        const workspaces = buildSidebarWorkspaces(NAV_SECTIONS, NAV_SECTIONS);
        const fullMenuIds = workspaces.flatMap((workspace) =>
            workspace.sections.flatMap((section) => section.items.map((item) => item.id)),
        );
        for (const id of MOBILE_NAVIGATION_SHORTCUT_IDS) {
            expect(fullMenuIds).toContain(id);
        }
    });

    it('keeps dynamic plugin panels in the full mobile menu without adding them to the five shortcuts', () => {
        const pluginItem = {
            ...NAV_SECTIONS[0].items[0],
            id: 'plugin-demo-panel',
            path: '/plugin/demo',
            label: 'Demo plugin panel',
        };
        const pluginSection = { ...NAV_SECTIONS[0], id: 'plugin-demo', items: [pluginItem] };
        const liveSections = [...NAV_SECTIONS, pluginSection];
        const workspaces = buildSidebarWorkspaces(NAV_SECTIONS, liveSections);
        const additionalIds = workspaces.find((workspace) => workspace.id === 'additional')
            ?.sections.flatMap((section) => section.items.map((item) => item.id)) ?? [];

        expect(additionalIds).toContain('plugin-demo-panel');
        expect(getMobileNavigationItems(liveSections, {}).map((item) => item.id))
            .toEqual(MOBILE_NAVIGATION_SHORTCUT_IDS);
    });

    it('ignores a shortcut that is absent from the live registry', () => {
        expect(getMobileNavigationItems([], {})).toEqual([]);
    });
});
