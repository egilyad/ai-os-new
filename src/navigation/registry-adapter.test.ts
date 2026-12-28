import { describe, expect, it } from 'vitest';
import type { NavSection, RouteMeta } from '../types/routing';
import { reconcileNavigation, descriptorsFromPlacements } from './registry-adapter';
import type { NavigationTabPlacement } from './workspace-placements';

const route = (id: string, path?: string): RouteMeta => ({
    id, path, labelKey: 'nav.overview', icon: null, color: 'var(--accent)',
});
const section = (items: RouteMeta[]): NavSection => ({ id: 'test', labelKey: 'nav.overview', items });
const placements: NavigationTabPlacement[] = [{
    workspaceId: 'workspace', tabId: 'home', label: 'Обзор', entryRouteId: 'dashboard',
    features: [
        { id: 'dashboard', kind: 'static-route', path: '/' },
        { id: 'component-registry', kind: 'component-passport', path: '/component-registry' },
    ],
}];

describe('registry adapter', () => {
    it('uses canonical metadata rather than snapshot paths', () => {
        const dashboard = route('dashboard');
        const passport = route('component-registry', '/components');
        const result = reconcileNavigation([section([dashboard, passport])], [], placements);
        expect(result.issues).toEqual([]);
        expect(result.workspaces[0].tabs[0].items[1]).toBe(passport);
        expect(result.workspaces[0].tabs[0].items[1].path).toBe('/components');
    });
    it('reports missing and unassigned routes without inventing destinations', () => {
        const result = reconcileNavigation([section([route('other')])], [], placements);
        expect(result.issues).toContainEqual({ kind: 'unknown-route', id: 'dashboard' });
        expect(result.issues).toContainEqual({ kind: 'unassigned-route', id: 'other' });
        expect(result.workspaces[0].tabs[0].items).toEqual([]);
    });
    it('keeps dynamic plugin sections separate', () => {
        const plugins = [section([route('plugin:example', '/plugins/example')])];
        const result = reconcileNavigation([section([route('dashboard'), route('component-registry')])], plugins, placements);
        expect(result.issues).toEqual([]);
        expect(result.pluginSections).toBe(plugins);
    });
    it('preserves workspace and tab order', () => {
        const descriptors = descriptorsFromPlacements(placements);
        expect(descriptors[0].entryRouteId).toBe('dashboard');
        expect(descriptors[0].tabs[0].routeIds).toEqual(['dashboard', 'component-registry']);
    });
});
