export interface QuickAccessRoute {
    id: string;
    path: string;
}

/** Resolve stored route IDs against the live registry and drop stale IDs. */
export function resolveQuickAccessRoutes(
    ids: readonly string[],
    routePaths: Readonly<Record<string, string>>,
): QuickAccessRoute[] {
    const seen = new Set<string>();
    return ids.flatMap((id) => {
        const path = routePaths[id];
        if (!path || seen.has(id)) return [];
        seen.add(id);
        return [{ id, path }];
    });
}
