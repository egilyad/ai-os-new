import type { NavSection, RouteMeta } from '../types/routing';

export interface WorkspaceTab {
    readonly id: string;
    /** Existing navigation item IDs, not new routes. */
    readonly routeIds: readonly string[];
}

export interface WorkspaceDescriptor {
    readonly id: string;
    readonly entryRouteId?: string;
    readonly tabs: readonly WorkspaceTab[];
}

export interface NavigationIssue {
    readonly kind: 'duplicate-workspace' | 'duplicate-tab' | 'duplicate-route' | 'unknown-route' | 'unassigned-route';
    readonly id: string;
}

export interface ProjectedTab {
    readonly id: string;
    readonly items: readonly RouteMeta[];
}

export interface ProjectedWorkspace {
    readonly id: string;
    readonly entryRouteId?: string;
    readonly tabs: readonly ProjectedTab[];
}

/** Validate the mapping independently of rendering. Plugin entries are additive. */
export function validateWorkspaceMapping(
    workspaces: readonly WorkspaceDescriptor[],
    sections: readonly NavSection[],
): NavigationIssue[] {
    const known = new Set(sections.flatMap((section) => section.items.map((item) => item.id)));
    const workspaceIds = new Set<string>();
    const tabIds = new Set<string>();
    const assigned = new Set<string>();
    const issues: NavigationIssue[] = [];
    for (const workspace of workspaces) {
        if (workspaceIds.has(workspace.id)) issues.push({ kind: 'duplicate-workspace', id: workspace.id });
        workspaceIds.add(workspace.id);
        for (const tab of workspace.tabs) {
            if (tabIds.has(tab.id)) issues.push({ kind: 'duplicate-tab', id: tab.id });
            tabIds.add(tab.id);
            for (const id of tab.routeIds) {
                if (assigned.has(id)) issues.push({ kind: 'duplicate-route', id });
                if (!known.has(id)) issues.push({ kind: 'unknown-route', id });
                assigned.add(id);
            }
        }
    }
    for (const id of known) {
        if (!assigned.has(id)) issues.push({ kind: 'unassigned-route', id });
    }
    return issues;
}

/** Project existing metadata without mutating it or changing routing/flags. */
export function projectWorkspaces(
    workspaces: readonly WorkspaceDescriptor[],
    sections: readonly NavSection[],
): ProjectedWorkspace[] {
    const items = new Map<string, RouteMeta>();
    for (const section of sections) {
        for (const item of section.items) {
            if (!items.has(item.id)) items.set(item.id, item);
        }
    }
    return workspaces.map((workspace) => ({
        id: workspace.id,
        entryRouteId: workspace.entryRouteId,
        tabs: workspace.tabs.map((tab) => ({
            id: tab.id,
            items: tab.routeIds.flatMap((id) => {
                const item = items.get(id);
                return item ? [item] : [];
            }),
        })),
    }));
}
