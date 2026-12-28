import { NAVIGATION_PLACEMENTS, type NavigationTabPlacement } from './workspace-placements';

export interface DemoNavigationItem {
    id: string;
    path: string | null;
    kind: NavigationTabPlacement['features'][number]['kind'];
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
            const identity = `${placement.workspaceId}/${placement.tabId}/${feature.id}`;
            if (seen.has(identity)) continue;
            seen.add(identity);
            tab.items.push({ id: feature.id, path: feature.path, kind: feature.kind });
            workspace.itemCount += 1;
        }
    }

    return [...workspaces.values()];
}
