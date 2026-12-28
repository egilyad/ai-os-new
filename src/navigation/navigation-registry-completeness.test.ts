import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from '../route-registry';
import { PANEL_COMPONENTS } from '../route-imports';
import { normalizeAppRoute } from '../shared/utils/normalize-app-route';
import { listComponentPassports } from '../component-registry/selectors';

const navigationItems = NAV_SECTIONS.flatMap((section) => section.items);

describe('navigation registry completeness', () => {
    it('maps every visible static navigation item to a route component or component passport', () => {
        const unresolved = navigationItems
            .filter((item) => item.id !== 'dashboard' && !item.componentId && !PANEL_COMPONENTS[item.id])
            .map((item) => item.id);
        expect(unresolved).toEqual([]);
    });

    it('resolves every component-linked navigation item to an existing passport', () => {
        const passportIds = new Set(listComponentPassports().map((passport) => passport.id));
        const linkedItems = navigationItems.filter((item) => item.componentId);

        expect(linkedItems.length).toBeGreaterThan(0);
        for (const item of linkedItems) {
            expect(passportIds.has(item.componentId!), item.id).toBe(true);
        }
    });

    it('assigns every static navigation item a unique canonical route path', () => {
        const paths = navigationItems.map((item) => normalizeAppRoute(item.path ?? item.id));
        expect(new Set(paths).size).toBe(paths.length);
    });

    it('uses the application root as the dashboard canonical path', () => {
        expect(navigationItems.find((item) => item.id === 'dashboard')?.path).toBe('/');
    });
});
