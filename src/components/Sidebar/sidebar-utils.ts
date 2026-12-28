import { safeJsonParse } from '../../kernel/utils/safe-json';
import { ssrSafeStorage } from '../../kernel/utils/ssr-storage';

const RECENT_KEY = 'mavis:palette:recent';
const PINNED_KEY = 'mavis:sidebar:pinned';
const MAX_RECENT = 8;

export const SIDEBAR_RECENT_UPDATED_EVENT = 'mavis:sidebar:recent-updated';
export const SIDEBAR_PINNED_UPDATED_EVENT = 'mavis:sidebar:pinned-updated';

function dispatchSidebarEvent(eventName: string) {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(eventName));
}

export function getRecent(): string[] {
    try {
        const parsed = safeJsonParse<unknown>(ssrSafeStorage.getItem(RECENT_KEY) || '[]');
        if (!Array.isArray(parsed)) return [];
        return [...new Set(parsed.filter((value): value is string =>
            typeof value === 'string' && value.length > 0,
        ))];
    } catch {
        return [];
    }
}

export function saveRecentPaths(paths: string[]) {
    try {
        const next = [...new Set(paths.filter((path) => typeof path === 'string' && path.length > 0))].slice(0, MAX_RECENT);
        if (JSON.stringify(next) === JSON.stringify(getRecent())) return;
        ssrSafeStorage.setItem(RECENT_KEY, JSON.stringify(next));
        dispatchSidebarEvent(SIDEBAR_RECENT_UPDATED_EVENT);
    } catch {
        /* storage unavailable */
    }
}

export function saveRecent(path: string) {
    if (!path) return;
    saveRecentPaths([path, ...getRecent().filter((value) => value !== path)]);
}

export function getPinned(): string[] {
    try {
        const parsed = safeJsonParse<unknown>(ssrSafeStorage.getItem(PINNED_KEY) || '[]');
        return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
    } catch {
        return [];
    }
}

export function savePinned(pinned: string[]) {
    try {
        ssrSafeStorage.setItem(PINNED_KEY, JSON.stringify(pinned));
        dispatchSidebarEvent(SIDEBAR_PINNED_UPDATED_EVENT);
    } catch {
        /* noop */
    }
}

const COLLAPSED_KEY = 'mavis:collapsedSections';

// Keep first-time navigation focused: large catalogs stay available but do not
// expand into dozens of links until the user opens the tab.
export const DEFAULT_COLLAPSED_SECTIONS = [
    'workspace-tab:cognitive-lab:debate-studio',
    'workspace-tab:cognitive-lab:reasoning',
    'workspace-tab:cognitive-lab:research',
    'workspace-tab:cognitive-lab:techniques',
    'workspace-tab:engineering:observability',
] as const;

export function getCollapsedSections(): Set<string> {
    try {
        const stored = ssrSafeStorage.getItem(COLLAPSED_KEY);
        if (stored === null) return new Set(DEFAULT_COLLAPSED_SECTIONS);
        const parsed = safeJsonParse<unknown>(stored);
        return new Set(
            Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [],
        );
    } catch {
        return new Set<string>();
    }
}

export function saveCollapsedSections(sections: Set<string>) {
    try {
        ssrSafeStorage.setItem(COLLAPSED_KEY, JSON.stringify([...sections]));
    } catch {
        /* noop */
    }
}
