/** Provide full hierarchy context when the sidebar is reduced to route icons. */
export function getCompactNavigationLabel(
    workspaceLabel: string,
    tabLabel: string,
    itemLabel: string,
): string {
    return [workspaceLabel, tabLabel, itemLabel].filter(Boolean).join(' · ');
}
