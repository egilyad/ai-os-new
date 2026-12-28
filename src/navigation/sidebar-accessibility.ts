/**
 * Stable DOM target for a sidebar tab's collapsible route list.
 * Sanitizing the composite key keeps it safe to reuse in CSS and test selectors.
 */
export function getSidebarSectionContentId(workspaceId: string, sectionId: string): string {
    const key = `${workspaceId}-${sectionId}`.replace(/[^a-zA-Z0-9_-]/g, '-');
    return `sidebar-section-content-${key}`;
}
