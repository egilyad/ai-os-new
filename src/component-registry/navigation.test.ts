import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS, getNavigationSections } from '../route-registry';
import { listComponentPassports } from './selectors';
import { normalizeAppRoute } from '../shared/utils/normalize-app-route';
import { PANEL_COMPONENTS } from '../route-imports';

describe('Component Registry navigation integration', () => {
    it('exposes one registry entry instead of duplicating every passport in the sidebar', () => {
        const section = NAV_SECTIONS.find((item) => item.id === 'section-component-passports');

        expect(section).toBeDefined();
        expect(section?.items).toHaveLength(1);
        expect(section?.items[0]).toMatchObject({
            id: 'component-registry',
            path: '/components',
            labelKey: 'nav.component_registry',
            lazy: true,
        });
    });

    it('exposes every component passport exactly once in the sidebar', () => {
        const navItems = NAV_SECTIONS.flatMap((section) => section.items);

        for (const passport of listComponentPassports()) {
            const entries = navItems.filter((item) => item.componentId === passport.id);
            expect(
                entries,
                `Expected exactly one sidebar entry for component passport ${passport.id}`,
            ).toHaveLength(1);
        }
    });

    it('keeps all registered passports available for the registry and detail routes', () => {
        const passports = listComponentPassports();

        expect(passports).toHaveLength(8);
        expect(new Set(passports.map((passport) => passport.id)).size).toBe(passports.length);

        for (const passport of passports) {
            expect(passport.id).toBeTruthy();
            expect(passport.name).toBeTruthy();
            expect(passport.statuses.menu).not.toBe('hidden');
            expect(`/components/${passport.id}`).toMatch(/^\/components\/[a-z0-9-]+$/);
        }
    });



    it('connects the unified registry route and every declared passport panel to a lazy panel', () => {
        expect(PANEL_COMPONENTS['component-registry']).toBeDefined();

        for (const passport of listComponentPassports()) {
            const panelId = passport.implementation.panelId;
            if (panelId) {
                expect(
                    PANEL_COMPONENTS[panelId],
                    `Missing PANEL_COMPONENTS mapping for ${passport.id} -> ${panelId}`,
                ).toBeDefined();
            }
        }
    });

    it('routes every implemented passport menu entry to its real panel', () => {
        const navItems = NAV_SECTIONS.flatMap((section) => section.items);

        for (const passport of listComponentPassports()) {
            const navItem = navItems.find((item) => item.componentId === passport.id);
            expect(navItem, `Missing menu entry for ${passport.id}`).toBeDefined();

            if (passport.implementation.panelId) {
                expect(
                    PANEL_COMPONENTS[navItem!.id],
                    `Menu route ${navItem!.id} for ${passport.id} must open its panel, not only the passport page`,
                ).toBeDefined();
            }
        }
    });

    it('keeps a stable detail route for every passport, including planned components', () => {
        const passports = listComponentPassports();
        const detailPaths = passports.map((passport) => `/components/${passport.id}`);

        expect(new Set(detailPaths).size).toBe(passports.length);
        for (const path of detailPaths) {
            expect(path).toMatch(/^\/components\/[a-z0-9-]+$/);
        }
    });

    it('exposes Concept Blending as its own Research panel without duplicating the passport entry', () => {
        const section = NAV_SECTIONS.find((item) => item.id === 'section-research');
        const item = section?.items.find((entry) => entry.id === 'concept-blender');

        expect(item).toMatchObject({
            id: 'concept-blender',
            label: 'Concept Blending',
            lazy: true,
            experimental: true,
        });
        expect(NAV_SECTIONS.flatMap((item) => item.items).filter((entry) => entry.id === 'concept-blender')).toHaveLength(1);
    });

    it('does not collide with any existing sidebar route or navigation ID', () => {
        const allItems = NAV_SECTIONS.flatMap((section) => section.items);
        const ids = allItems.map((item) => item.id);
        const paths = allItems.map((item) => normalizeAppRoute(item.path ?? item.id));

        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(paths).size).toBe(paths.length);
    });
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


describe('normalizeAppRoute', () => {
    it('maps relative and absolute forms to the same in-app route', () => {
        expect(normalizeAppRoute('components')).toBe('/components');
        expect(normalizeAppRoute('/components')).toBe('/components');
        expect(normalizeAppRoute('///components')).toBe('/components');
    });

    it('normalizes the default route and trims whitespace', () => {
        expect(normalizeAppRoute('  /  ')).toBe('/');
        expect(normalizeAppRoute('  assistant  ')).toBe('/assistant');
    });
});

// All navigation surfaces consume this same projection, including plugin panels.
describe('Shared navigation projection', () => {
    it('keeps every passport reachable exactly once after deduplication', () => {
        const items = getNavigationSections().flatMap((section) => section.items);
        for (const passport of listComponentPassports()) {
            expect(items.filter((item) => item.componentId === passport.id), passport.id).toHaveLength(1);
        }
    });

    it('has unique ids and normalized paths in the shared projection', () => {
        const items = getNavigationSections().flatMap((section) => section.items);
        const ids = items.map((item) => item.id);
        const paths = items.map((item) => normalizeAppRoute(item.path ?? item.id));
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(paths).size).toBe(paths.length);
    });
});
