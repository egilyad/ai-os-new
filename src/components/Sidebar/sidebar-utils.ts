import { safeJsonParse } from '../../kernel/utils/safe-json';
import { ssrSafeStorage } from '../../kernel/utils/ssr-storage';

const RECENT_KEY = 'mavis:palette:recent';
const PINNED_KEY = 'mavis:sidebar:pinned';

export function getRecent(): string[] {
    try {
        const parsed = safeJsonParse<unknown>(ssrSafeStorage.getItem(RECENT_KEY) || '[]');
        return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
    } catch {
        return [];
    }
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
    } catch {
        /* noop */
    }
}

const COLLAPSED_KEY = 'mavis:collapsedSections';

export function getCollapsedSections(): Set<string> {
    try {
        const parsed = safeJsonParse<unknown>(ssrSafeStorage.getItem(COLLAPSED_KEY) || '[]');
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
