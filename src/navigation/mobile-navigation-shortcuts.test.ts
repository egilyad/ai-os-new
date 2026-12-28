import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';
import { getNavigationItemPath } from './get-navigation-item-path';
import { getMobileNavigationItems, MOBILE_NAVIGATION_SHORTCUT_IDS } from './mobile-navigation-shortcuts';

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
                ? { ...item, featureFlag: 'experimental' as const }
                : item),
        }));
        expect(getMobileNavigationItems(flaggedSections, { experimental: false }).map((item) => item.id))
            .toEqual(['dashboard', 'agents', 'chat-sessions', 'chat']);
        expect(getMobileNavigationItems(flaggedSections, { experimental: true }).map((item) => item.id))
            .toEqual(MOBILE_NAVIGATION_SHORTCUT_IDS);
    });

    it('ignores a shortcut that is absent from the live registry', () => {
        expect(getMobileNavigationItems([], {})).toEqual([]);
    });
});
