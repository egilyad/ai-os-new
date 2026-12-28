import { describe, expect, it } from 'vitest';
import type { NavSection, RouteMeta } from '../types/routing';
import { projectWorkspaces, validateWorkspaceMapping, type WorkspaceDescriptor } from './workspace-core';

const item = (id: string): RouteMeta => ({
    id, labelKey: 'nav.overview', icon: null, color: 'var(--accent)',
});
const sections: NavSection[] = [{
    id: 'test', labelKey: 'nav.overview', items: [item('dashboard'), item('assistant')],
}];
const workspaces: WorkspaceDescriptor[] = [{
    id: 'workspace', entryRouteId: 'assistant', tabs: [{ id: 'tab', routeIds: ['assistant', 'dashboard'] }],
}];

describe('workspace navigation core', () => {
    it('preserves declared order and original route metadata', () => {
        const projected = projectWorkspaces(workspaces, sections);
        expect(projected[0].entryRouteId).toBe('assistant');
        expect(projected[0].tabs[0].items.map((entry) => entry.id)).toEqual(['assistant', 'dashboard']);
        expect(projected[0].tabs[0].items[0]).toBe(sections[0].items[1]);
        expect(validateWorkspaceMapping(workspaces, sections)).toEqual([]);
    });
    it('reports missing, duplicate and unknown references', () => {
        const invalid: WorkspaceDescriptor[] = [
            { id: 'w', tabs: [{ id: 't', routeIds: ['dashboard', 'dashboard', 'missing'] }] },
            { id: 'w', tabs: [{ id: 't', routeIds: [] }] },
        ];
        expect(validateWorkspaceMapping(invalid, sections)).toEqual([
            { kind: 'duplicate-route', id: 'dashboard' },
            { kind: 'unknown-route', id: 'missing' },
            { kind: 'duplicate-workspace', id: 'w' },
            { kind: 'duplicate-tab', id: 't' },
            { kind: 'unassigned-route', id: 'assistant' },
        ]);
    });
    it('does not invent routes for missing references', () => {
        const projected = projectWorkspaces([{ id: 'w', tabs: [{ id: 't', routeIds: ['missing'] }] }], sections);
        expect(projected[0].tabs[0].items).toEqual([]);
    });
    it('keeps planned and feature-flagged metadata intact', () => {
        const planned = { ...item('planned'), status: 'planned' as const };
        const projected = projectWorkspaces([{ id: 'w', tabs: [{ id: 't', routeIds: ['planned'] }] }],
            [{ ...sections[0], items: [planned] }]);
        expect(projected[0].tabs[0].items[0]).toBe(planned);
    });
    it('accepts an empty registry and empty mapping', () => {
        expect(validateWorkspaceMapping([], [])).toEqual([]);
        expect(projectWorkspaces([], [])).toEqual([]);
    });
});
