import type { SidebarWorkspace } from './sidebar-workspaces';

export function filterSidebarWorkspaces(
    workspaces: readonly SidebarWorkspace[],
    query: string,
    translate: (key: string) => string,
): SidebarWorkspace[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return workspaces.map((workspace) => ({
        ...workspace,
        sections: workspace.sections.map((section) => ({ ...section, items: [...section.items] })),
    }));

    return workspaces.map((workspace) => {
        const workspaceMatches = translate(workspace.label).toLocaleLowerCase().includes(normalizedQuery);
        const sections = workspace.sections.map((section) => {
            const sectionMatches = translate(section.label ?? section.labelKey).toLocaleLowerCase().includes(normalizedQuery);
            const items = workspaceMatches || sectionMatches
                ? [...section.items]
                : section.items.filter((item) => {
                    const searchableValues = [
                        item.label ?? translate(item.labelKey),
                        item.id,
                        item.path ?? '',
                    ];
                    return searchableValues.some((value) =>
                        value.toLocaleLowerCase().includes(normalizedQuery),
                    );
                });
            return { ...section, items };
        }).filter((section) => section.items.length > 0);
        return { ...workspace, sections };
    }).filter((workspace) => workspace.sections.length > 0);
}
