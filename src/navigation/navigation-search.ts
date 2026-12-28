/** Build a normalized search corpus from a navigation item and its hierarchy. */
export function buildNavigationSearchText(...values: Array<string | null | undefined>): string {
    return values
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .map((value) => value.trim())
        .join(' ')
        .toLocaleLowerCase();
}
