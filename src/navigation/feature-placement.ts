import { NAVIGATION_PLACEMENTS, type NavigationTabPlacement } from './workspace-placements';

/** Validate placement identity, not route existence or runtime renderer availability. */
export function validateFeaturePlacements(tabs: readonly NavigationTabPlacement[]): string[] {
    const errors: string[] = [];
    const tabKeys = new Set<string>();
    const featureIds = new Set<string>();
    for (const tab of tabs) {
        const key = JSON.stringify([tab.workspaceId, tab.tabId]);
        if (tabKeys.has(key)) errors.push('duplicate-tab:' + key);
        tabKeys.add(key);
        for (const feature of tab.features) {
            if (featureIds.has(feature.id)) errors.push('duplicate-feature:' + feature.id);
            featureIds.add(feature.id);
            if (feature.kind === 'generated-technique' && (tab.workspaceId !== 'cognitive-lab' || tab.tabId !== 'techniques')) {
                errors.push('misplaced-technique:' + feature.id);
            }
        }
    }
    return errors;
}

export function getFeaturePlacement(id: string, tabs: readonly NavigationTabPlacement[] = NAVIGATION_PLACEMENTS) {
    for (const tab of tabs) {
        const feature = tab.features.find((entry) => entry.id === id);
        if (feature) return { workspaceId: tab.workspaceId, tabId: tab.tabId, feature };
    }
    return undefined;
}
