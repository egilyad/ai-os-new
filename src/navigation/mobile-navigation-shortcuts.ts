import type { NavSection, RouteMeta } from '../types/routing';

export const MOBILE_NAVIGATION_SHORTCUT_IDS = [
    'dashboard',
    'agents',
    'tasks',
    'chat-sessions',
    'chat',
] as const;

/** Resolve the curated mobile shortcuts against the same live registry as desktop navigation. */
export function getMobileNavigationItems(
    sections: readonly NavSection[],
    featureFlags: Readonly<Record<string, boolean>>,
): RouteMeta[] {
    const routes = new Map<string, RouteMeta>();
    for (const section of sections) {
        for (const item of section.items) {
            if (!routes.has(item.id)) routes.set(item.id, item);
        }
    }

    return MOBILE_NAVIGATION_SHORTCUT_IDS.flatMap((id) => {
        const item = routes.get(id);
        return item && (!item.featureFlag || featureFlags[item.featureFlag]) ? [item] : [];
    });
}
