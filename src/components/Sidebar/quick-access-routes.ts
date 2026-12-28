export interface QuickAccessRoute {
    id: string;
    path: string;
}

/** Resolve persisted route IDs or canonical recent URLs against the live registry. */
export function resolveQuickAccessRoutes(
    values: readonly string[],
    routePaths: Readonly<Record<string, string>>,
): QuickAccessRoute[] {
    const seen = new Set<string>();
    return values.flatMap((value) => {
        const entry = Object.entries(routePaths).find(
            ([id, path]) => id === value || path === value,
        );
        if (!entry) return [];
        const [id, path] = entry;
        if (seen.has(id)) return [];
        seen.add(id);
        return [{ id, path }];
    });
}
