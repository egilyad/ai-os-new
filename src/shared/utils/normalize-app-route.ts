/** Normalize an internal application route to exactly one leading slash. */
export function normalizeAppRoute(path: string): string {
    const normalized = path.trim().replace(/^\\/+/, '');
    return normalized ? `/${normalized}` : '/';
}
