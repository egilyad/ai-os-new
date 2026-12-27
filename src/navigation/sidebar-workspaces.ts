import type { NavSection } from '../types/routing';
import { NAVIGATION_PLACEMENTS } from './workspace-placements';
import { reconcileNavigation } from './registry-adapter';

export interface SidebarSection extends NavSection {
    label?: string;
}
export interface SidebarWorkspace {
    id: string;
    label: string;
    sections: SidebarSection[];
}

const WORKSPACE_LABELS: Record<string, string> = {
    workspace: 'Рабочее пространство',
    'cognitive-lab': 'Когнитивная лаборатория',
    agents: 'Агенты',
    knowledge: 'Знания',
    engineering: 'Инженерия',
    administration: 'Администрирование',
};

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
        label: WORKSPACE_LABELS[w.id] ?? w.id,
        sections: w.tabs.map(tab => {
            const placement = NAVIGATION_PLACEMENTS.find(p => p.workspaceId === w.id && p.tabId === tab.id);
            const items = tab.items.filter(item => {
                if (assigned.has(item.id)) return false;
                assigned.add(item.id);
                return true;
            });
            return { id: 'workspace-tab:' + w.id + ':' + tab.id, label: placement?.label ?? tab.id,
                labelKey: 'nav.overview' as NavSection['labelKey'], items };
        }).filter(s => s.items.length > 0),
    })).filter(w => w.sections.length > 0);
    const remaining = availableSections.map(s => ({
        ...s, items: s.items.filter(i => !assigned.has(i.id)),
    })).filter(s => s.items.length > 0);
    if (remaining.length) workspaces.push({ id: 'additional', label: 'Дополнительно', sections: remaining });
    return workspaces;
}
