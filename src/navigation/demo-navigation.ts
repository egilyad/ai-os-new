import { NAVIGATION_PLACEMENTS, type NavigationTabPlacement } from './workspace-placements';

export interface DemoNavigationItem {
    id: string;
    path: string | null;
    kind: NavigationTabPlacement['features'][number]['kind'] | 'plugin-placeholder';
}

export interface DemoNavigationTab {
    id: string;
    label: string;
    items: DemoNavigationItem[];
}

export interface DemoNavigationWorkspace {
    id: string;
    tabs: DemoNavigationTab[];
    itemCount: number;
}

export function buildDemoNavigation(
    placements: readonly NavigationTabPlacement[] = NAVIGATION_PLACEMENTS,
): DemoNavigationWorkspace[] {
    const workspaces = new Map<string, DemoNavigationWorkspace>();
    const seen = new Set<string>();

    for (const placement of placements) {
        let workspace = workspaces.get(placement.workspaceId);
        if (!workspace) {
            workspace = { id: placement.workspaceId, tabs: [], itemCount: 0 };
            workspaces.set(placement.workspaceId, workspace);
        }

        let tab = workspace.tabs.find((candidate) => candidate.id === placement.tabId);
        if (!tab) {
            tab = { id: placement.tabId, label: placement.label, items: [] };
            workspace.tabs.push(tab);
        }

        for (const feature of placement.features) {
            const identity = feature.id;
            if (seen.has(identity)) continue;
            seen.add(identity);
            tab.items.push({ id: feature.id, path: feature.path, kind: feature.kind });
            workspace.itemCount += 1;
        }
    }

    // PluginHost is intentionally absent from the public demo shell.
    // Keep a visible catalog placeholder without importing runtime discovery.
    const integrations = workspaces.get('administration')?.tabs.find((tab) => tab.id === 'integrations');
    if (integrations && !seen.has('plugin:catalog')) {
        integrations.items.push({ id: 'plugin:catalog', path: null, kind: 'plugin-placeholder' });
        const administration = workspaces.get('administration');
        if (administration) administration.itemCount += 1;
    }

    return [...workspaces.values()];
}


export interface DemoNavigationSearchResult {
    item: DemoNavigationItem;
    tabId: string;
    tabLabel: string;
}

/** Search every tab in the selected workspace without changing its runtime boundary. */
export function searchDemoWorkspaceItems(
    workspace: DemoNavigationWorkspace,
    query: string,
): DemoNavigationSearchResult[] {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];

    return workspace.tabs.flatMap((tab) =>
        tab.items
            .filter((item) => `${item.id} ${item.id.replace(/[-_]/g, ' ')} ${tab.label}`.toLocaleLowerCase().includes(term))
            .map((item) => ({ item, tabId: tab.id, tabLabel: tab.label })),
    );
}
