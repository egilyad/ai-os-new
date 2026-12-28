import { describe, expect, it } from 'vitest';
import type { NavSection, RouteMeta } from '../types/routing';
import { buildSidebarWorkspaces } from './sidebar-workspaces';

const item = (id: string): RouteMeta => ({
    id, labelKey: 'nav.overview', icon: null, color: 'var(--accent)',
});
const section = (id: string, items: RouteMeta[]): NavSection => ({
    id, labelKey: 'nav.overview', items,
});
describe('sidebar workspace projection', () => {
    it('places known entries in workspace tabs and preserves metadata', () => {
        const dashboard = item('dashboard');
        const sections = [section('static', [dashboard])];
        const result = buildSidebarWorkspaces(sections, sections);
        expect(result[0].id).toBe('workspace');
        expect(result[0].sections[0].items[0]).toBe(dashboard);
    });
    it('keeps new and plugin entries accessible', () => {
        const unknown = item('new-panel');
        const plugin = { ...item('plugin:demo'), path: '/plugins/demo' };
        const result = buildSidebarWorkspaces([section('static', [unknown])],
            [section('static', [unknown]), section('plugins', [plugin])]);
        expect(result.flatMap(w => w.sections.flatMap(s => s.items))).toEqual([unknown, plugin]);
        expect(result.find((workspace) => workspace.id === 'additional')?.sections[0].items[0].path)
            .toBe('/plugins/demo');
    });
    it('keeps duplicate plugin and unplaced route IDs only once', () => {
        const unplaced = item('new-static-panel');
        const plugin = item('plugin:demo');
        const duplicatePlugin = { ...item('plugin:demo'), label: 'Duplicate contribution' };
        const result = buildSidebarWorkspaces(
            [section('static', [unplaced])],
            [
                section('static', [unplaced]),
                section('plugin-a', [plugin]),
                section('plugin-b', [duplicatePlugin]),
            ],
        );
        const visible = result.flatMap(w => w.sections.flatMap(s => s.items));
        expect(visible.map(entry => entry.id)).toEqual(['new-static-panel', 'plugin:demo']);
        expect(visible[1]).toBe(plugin);
    });

    it('does not resurrect entries absent from the available registry', () => {
        const result = buildSidebarWorkspaces([section('static', [item('dashboard')])], []);
        expect(result.flatMap(w => w.sections.flatMap(s => s.items))).toEqual([]);
    });
});
