import type { NavSection } from '../types/routing';
import { reconcileNavigation } from './registry-adapter';

export interface SidebarSection extends NavSection {
    label?: string;
}
export interface SidebarWorkspace {
    id: string;
    label: string;
    sections: SidebarSection[];
}


/** Project only live registry entries. Preserve new/unassigned and plugin items
 * in a separate section rather than silently hiding them. No route creation.
 */
export function buildSidebarWorkspaces(
    staticSections: readonly NavSection[],
    availableSections: readonly NavSection[],
): SidebarWorkspace[] {
    const staticIds = new Set(staticSections.flatMap(s => s.items.map(i => i.id)));
    const availableIds = new Set(availableSections.flatMap(s => s.items.map(i => i.id)));
    const liveStatic = staticSections.map(s => ({
        ...s, items: s.items.filter(i => availableIds.has(i.id)),
    }));
    const plugins = availableSections.map(s => ({
        ...s, items: s.items.filter(i => !staticIds.has(i.id)),
    })).filter(s => s.items.length > 0);
    const result = reconcileNavigation(liveStatic, plugins);
    const assigned = new Set<string>();
    const workspaces: SidebarWorkspace[] = result.workspaces.map(w => ({
        id: w.id,
        label: 'navigation.workspace.' + w.id,
        sections: w.tabs.map(tab => {
            const items = tab.items.filter(item => {
                if (assigned.has(item.id)) return false;
                assigned.add(item.id);
                return true;
            });
            return { id: 'workspace-tab:' + w.id + ':' + tab.id, label: 'navigation.tab.' + tab.id,
                labelKey: 'nav.overview' as NavSection['labelKey'], items };
        }).filter(s => s.items.length > 0),
    })).filter(w => w.sections.length > 0);
    const remaining = availableSections.map(s => ({
        ...s, items: s.items.filter(i => !assigned.has(i.id)),
    })).filter(s => s.items.length > 0);
    if (remaining.length) workspaces.push({ id: 'additional', label: 'navigation.workspace.additional', sections: remaining });
    return workspaces;
}
