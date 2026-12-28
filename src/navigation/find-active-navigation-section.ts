import { isNavigationPathActive } from './is-navigation-path-active';

interface NavigationSectionLike {
    id: string;
    items: readonly { id: string; path?: string | null }[];
}

/** Resolve the section that owns the active route, including nested destinations. */
export function findActiveNavigationSectionId(
    sections: readonly NavigationSectionLike[],
    activeRouteId: string,
    pathname: string,
): string | undefined {
    return sections.find((section) => section.items.some((item) =>
        item.id === activeRouteId ||
        (item.path != null && isNavigationPathActive(pathname, item.path)),
    ))?.id;
}
