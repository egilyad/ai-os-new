import { describe, expect, it } from 'vitest';
import { listComponentPassports } from '../component-registry/selectors';
import { TECHNIQUE_NAV_ITEMS } from '../components/TechniquePanels/technique-panels-bundle';
import { DEMO_COMPONENT_CATALOG } from '../demo-component-catalog';
import { CONTENT_SECTIONS } from '../route-registry-content';
import { CORE_SECTIONS } from '../route-registry-core';
import { SYSTEM_SECTIONS } from '../route-registry-system';
import { buildDemoNavigation } from './demo-navigation';
import { NAVIGATION_PLACEMENTS } from './workspace-placements';

const sections = [...CORE_SECTIONS, ...SYSTEM_SECTIONS, ...CONTENT_SECTIONS];
const techniqueIds = new Set(TECHNIQUE_NAV_ITEMS.map((item) => item.id));
const canonicalStaticRouteIds = sections
    .flatMap((section) => section.items.map((item) => item.id))
    .filter((id) => !techniqueIds.has(id));
const placementIds = NAVIGATION_PLACEMENTS.flatMap((placement) => placement.features);
const sorted = (ids: string[]) => [...ids].sort();

describe('public Demo navigation completeness', () => {
    it('covers every canonical static route exactly once', () => {
        const placed = placementIds.filter((item) => item.kind === 'static-route').map((item) => item.id);

        expect(new Set(canonicalStaticRouteIds).size).toBe(canonicalStaticRouteIds.length);
        expect(new Set(placed).size).toBe(placed.length);
        expect(placed).toHaveLength(222);
        expect(sorted(placed)).toEqual(sorted(canonicalStaticRouteIds));
    });

    it('covers every generated technique exactly once', () => {
        const placed = placementIds.filter((item) => item.kind === 'generated-technique').map((item) => item.id);
        const canonical = TECHNIQUE_NAV_ITEMS.map((item) => item.id);

        expect(new Set(canonical).size).toBe(canonical.length);
        expect(new Set(placed).size).toBe(placed.length);
        expect(placed).toHaveLength(58);
        expect(sorted(placed)).toEqual(sorted(canonical));
    });

    it('keeps the Component Registry directory and all curated passports complete', () => {
        const directoryEntries = placementIds.filter((item) => item.kind === 'component-passport').map((item) => item.id);
        const registeredPassports = listComponentPassports().map((item) => item.id);
        const publicPassports = DEMO_COMPONENT_CATALOG.map((item) => item.id);

        expect(directoryEntries).toEqual(['component-registry']);
        expect(new Set(registeredPassports).size).toBe(registeredPassports.length);
        expect(publicPassports).toHaveLength(8);
        expect(sorted(publicPassports)).toEqual(sorted(registeredPassports));
    });

    it('renders the complete six-workspace inventory without missing or extra items', () => {
        const navigation = buildDemoNavigation();
        const actualIds = navigation.flatMap((workspace) =>
            workspace.tabs.flatMap((tab) => tab.items.map((item) => item.id)),
        );
        const expectedIds = [
            ...canonicalStaticRouteIds,
            ...TECHNIQUE_NAV_ITEMS.map((item) => item.id),
            'component-registry',
            'plugin:catalog',
        ];

        expect(navigation.map((workspace) => workspace.id)).toEqual([
            'workspace',
            'cognitive-lab',
            'agents',
            'knowledge',
            'engineering',
            'administration',
        ]);
        expect(placementIds).toHaveLength(281);
        expect(actualIds).toHaveLength(282);
        expect(new Set(actualIds).size).toBe(actualIds.length);
        expect(sorted(actualIds)).toEqual(sorted(expectedIds));
    });
});
