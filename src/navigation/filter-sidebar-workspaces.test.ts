import { describe, expect, it } from 'vitest';
import type { RouteMeta } from '../types/routing';
import type { SidebarWorkspace } from './sidebar-workspaces';
import { filterSidebarWorkspaces } from './filter-sidebar-workspaces';

const item = (id: string, labelKey: string): RouteMeta => ({
    id, labelKey: labelKey as RouteMeta['labelKey'], icon: null, color: 'var(--accent)',
});
const workspaces: SidebarWorkspace[] = [{
    id: 'agents',
    label: 'workspace.agents',
    sections: [{
        id: 'agents-runtime',
        label: 'tab.runtime',
        labelKey: 'nav.overview',
        items: [item('agent-runtime', 'Agent Runtime'), item('agent-directory', 'Directory')],
    }],
}, {
    id: 'knowledge',
    label: 'workspace.knowledge',
    sections: [{
        id: 'knowledge-library',
        label: 'tab.library',
        labelKey: 'nav.overview',
        items: [item('knowledge-base', 'Knowledge Base')],
    }],
}];
const translate = (key: string) => ({
    'workspace.agents': 'Agents',
    'workspace.knowledge': 'Knowledge',
    'tab.runtime': 'Agent Runtime',
    'tab.library': 'Knowledge Library',
    'Agent Runtime': 'Agent Runtime',
    Directory: 'Directory',
    'Knowledge Base': 'Knowledge Base',
}[key] ?? key);

describe('sidebar workspace search', () => {
    it('matches route labels without leaking unrelated items', () => {
        const result = filterSidebarWorkspaces(workspaces, 'directory', translate);
        expect(result.flatMap((workspace) => workspace.sections.flatMap((section) => section.items.map((item) => item.id))))
            .toEqual(['agent-directory']);
    });

    it('matches a tab label and reveals all items in that tab', () => {
        const result = filterSidebarWorkspaces(workspaces, 'runtime', translate);
        expect(result[0].sections[0].items.map((item) => item.id)).toEqual(['agent-runtime', 'agent-directory']);
    });

    it('matches a workspace label and reveals its sections only', () => {
        const result = filterSidebarWorkspaces(workspaces, 'knowledge', translate);
        expect(result.map((workspace) => workspace.id)).toEqual(['knowledge']);
        expect(result[0].sections[0].items.map((item) => item.id)).toEqual(['knowledge-base']);
    });

    it('matches route IDs even when the visible label differs', () => {
        const result = filterSidebarWorkspaces(workspaces, 'agent-directory', translate);
        expect(result.flatMap((workspace) => workspace.sections.flatMap((section) => section.items.map((item) => item.id))))
            .toEqual(['agent-directory']);
    });

    it('matches canonical route paths', () => {
        const withPath: SidebarWorkspace[] = [{
            ...workspaces[0],
            sections: [{
                ...workspaces[0].sections[0],
                items: [{ ...item('component-registry', 'Components'), path: '/components' }],
            }],
        }];
        const result = filterSidebarWorkspaces(withPath, '/components', translate);
        expect(result[0].sections[0].items.map((entry) => entry.id)).toEqual(['component-registry']);
    });

    it('returns the complete navigation when the query is blank', () => {
        expect(filterSidebarWorkspaces(workspaces, '   ', translate)).toEqual(workspaces);
    });
});
