import type { RouteMeta } from '../types/routing';
import { normalizeAppRoute } from '../shared/utils/normalize-app-route';

/** Return the same canonical destination used when AppRoutes registers a navigation item. */
export function getNavigationItemPath(item: Pick<RouteMeta, 'id' | 'path'>): string {
    return normalizeAppRoute(item.path ?? item.id);
}
