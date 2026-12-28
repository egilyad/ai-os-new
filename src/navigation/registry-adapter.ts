import type { NavSection } from '../types/routing';
import { NAVIGATION_PLACEMENTS, type NavigationTabPlacement } from './workspace-placements';
import { projectWorkspaces, validateWorkspaceMapping, type WorkspaceDescriptor } from './workspace-core';

/** Placement IDs refer to existing registry IDs, including the component passport
 * and technique panels. Paths and metadata always come from the live registry.
 * Plugin contributions are supplied separately and remain dynamic.
 */
export function descriptorsFromPlacements(tabs: readonly NavigationTabPlacement[]): WorkspaceDescriptor[] {
    const workspaces = new Map<string, { id: string; entryRouteId?: string; tabs: { id: string; routeIds: string[] }[] }>();
    for (const tab of tabs) {
        let workspace = workspaces.get(tab.workspaceId);
        if (!workspace) {
            workspace = { id: tab.workspaceId, entryRouteId: tab.entryRouteId, tabs: [] };
            workspaces.set(tab.workspaceId, workspace);
        }
        workspace.tabs.push({ id: tab.tabId, routeIds: tab.features.map((feature) => feature.id) });
    }
    return [...workspaces.values()];
}

/** Pure adapter; does not register routes or change the existing sidebar. */
export function reconcileNavigation(
    staticSections: readonly NavSection[],
    pluginSections: readonly NavSection[] = [],
    placements: readonly NavigationTabPlacement[] = NAVIGATION_PLACEMENTS,
) {
    const descriptors = descriptorsFromPlacements(placements);
    const issues = validateWorkspaceMapping(descriptors, staticSections);
    return {
        workspaces: projectWorkspaces(descriptors, staticSections),
        issues,
        // Keep plugin contributions separate from the fixed taxonomy.
        pluginSections,
    };
}
