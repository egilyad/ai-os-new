import { CORE_SECTIONS } from './route-registry-core';
import { SYSTEM_SECTIONS } from './route-registry-system';
import { CONTENT_SECTIONS } from './route-registry-content';
import { Puzzle } from 'lucide-react';
import type { RouteMeta, NavSection } from './types/routing';
import { pluginHost } from './kernel/instances';
import { pluginPanelPath } from './plugin-panels';
import { normalizeAppRoute } from './shared/utils/normalize-app-route';

export type { RouteMeta, NavSection };

const COMPONENT_PASSPORT_SECTION: NavSection = {
    id: 'section-component-passports',
    labelKey: 'nav.section_components' as RouteMeta['labelKey'],
    items: [
        {
            id: 'component-registry',
            path: '/components',
            labelKey: 'nav.component_registry' as RouteMeta['labelKey'],
            icon: <Puzzle size={16} />,
            color: 'var(--accent)',
            lazy: true,
        },
    ],
};

export const NAV_SECTIONS: NavSection[] = [
    ...CORE_SECTIONS,
    ...SYSTEM_SECTIONS,
    ...CONTENT_SECTIONS,
    COMPONENT_PASSPORT_SECTION,
];

/**
 * P3-1: динамическая секция навигации для `contributes.panels`.
 * Читается из PluginHost; без зарегистрированных панелей возвращает [].
 */
export function getPluginNavSections(): NavSection[] {
    let panels: ReturnType<typeof pluginHost.listPanels>;
    try {
        panels = pluginHost?.listPanels?.() ?? [];
    } catch (error) {
        // The kernel may not have registered PluginHost yet (early boot and isolated tests).
        // Plugin navigation is additive, so an unavailable host means no plugin section.
        if (error instanceof Error && error.message.startsWith('ServiceNotRegisteredError: pluginHost')) return [];
        throw error;
    }
    if (panels.length === 0) return [];
    const items: RouteMeta[] = panels.map((p) => ({
        id: `plugin:${p.id}`,
        path: pluginPanelPath(p.id),
        labelKey: (p.titleKey ?? 'plugin.panels') as RouteMeta['labelKey'],
        ...(p.titleKey ? {} : { label: p.id }),
        icon: <Puzzle size={16} />,
        color: 'var(--accent)',
        lazy: true,
        experimental: true,
    }));
    return [
        {
            id: 'section-plugins',
            labelKey: 'nav.section_plugins' as RouteMeta['labelKey'],
            items,
        },
    ];
}

// Guard against duplicate nav ids (FA-01): a duplicate id produces a double
// sidebar entry and a dead duplicate route. Fail fast in dev.
if (import.meta.env?.DEV) {
    const seen = new Map<string, string>();
    for (const section of NAV_SECTIONS) {
        for (const item of section.items) {
            if (seen.has(item.id)) {
                throw new Error(
                    `Duplicate nav id '${item.id}' in section '${section.id}' ` +
                        `(already defined in '${seen.get(item.id)}')`,
                );
            }
            seen.set(item.id, section.id);
        }
    }
}

/** Canonical navigation shared by sidebar, desktop and navigation graph. */
export function getNavigationSections(): NavSection[] {
    const ids = new Set<string>();
    const paths = new Set<string>();
    return [...NAV_SECTIONS, ...getPluginNavSections()].map((section) => ({
        ...section,
        items: section.items.filter((item) => {
            const path = normalizeAppRoute(item.path ?? item.id);
            if (ids.has(item.id) || paths.has(path)) return false;
            ids.add(item.id);
            paths.add(path);
            return true;
        }),
    })).filter((section) => section.items.length > 0);
}
