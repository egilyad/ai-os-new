import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    DEFAULT_COLLAPSED_SECTIONS, DEFAULT_COLLAPSED_WORKSPACES, getCollapsedSections, getCollapsedWorkspaces, getPinned, getRecent, saveCollapsedSections, saveCollapsedWorkspaces, savePinned, saveRecent, saveRecentPaths,
    SIDEBAR_PINNED_UPDATED_EVENT, SIDEBAR_RECENT_UPDATED_EVENT,
} from './sidebar-utils';

const values = new Map<string, string>();
const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
} as Storage;

describe('sidebar preference persistence', () => {
    beforeEach(() => {
        values.clear();
        vi.stubGlobal('localStorage', storage);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('normalizes recent navigation history and keeps the newest eight unique paths', () => {
        storage.setItem('mavis:palette:recent', JSON.stringify(['chat', 'chat', '', 4, 'dashboard']));
        expect(getRecent()).toEqual(['chat', 'dashboard']);
        saveRecent('chat');
        expect(getRecent()).toEqual(['chat', 'dashboard']);
        for (let index = 0; index < 10; index += 1) saveRecent(`route-${index}`);
        expect(getRecent()).toEqual([
            'route-9', 'route-8', 'route-7', 'route-6',
            'route-5', 'route-4', 'route-3', 'route-2',
        ]);
    });

    it('publishes same-tab update events when recent and pinned preferences change', () => {
        const events: string[] = [];
        const listener = (event: Event) => events.push(event.type);
        window.addEventListener(SIDEBAR_RECENT_UPDATED_EVENT, listener);
        window.addEventListener(SIDEBAR_PINNED_UPDATED_EVENT, listener);
        saveRecent('chat');
        savePinned(['chat']);
        window.removeEventListener(SIDEBAR_RECENT_UPDATED_EVENT, listener);
        window.removeEventListener(SIDEBAR_PINNED_UPDATED_EVENT, listener);
        expect(events).toEqual([SIDEBAR_RECENT_UPDATED_EVENT, SIDEBAR_PINNED_UPDATED_EVENT]);
    });

    it('restores pinned navigation items from storage', () => {
        savePinned(['dashboard', 'chat']);
        // A fresh getter call models a component remount or page reload.
        expect(getPinned()).toEqual(['dashboard', 'chat']);
    });

    it('starts with large navigation catalogs collapsed on a fresh install', () => {
        expect(getCollapsedSections()).toEqual(new Set(DEFAULT_COLLAPSED_SECTIONS));
        expect(getCollapsedWorkspaces()).toEqual(new Set(DEFAULT_COLLAPSED_WORKSPACES));
    });

    it('persists workspace collapse independently from nested tabs', () => {
        const collapsed = new Set(['cognitive-lab', 'engineering']);
        saveCollapsedWorkspaces(collapsed);
        expect(getCollapsedWorkspaces()).toEqual(collapsed);
        expect(getCollapsedSections()).toEqual(new Set(DEFAULT_COLLAPSED_SECTIONS));
    });

    it('respects an explicit empty collapsed-tab preference', () => {
        saveCollapsedSections(new Set());
        expect(getCollapsedSections()).toEqual(new Set());
        // Workspace collapse is persisted independently; an untouched workspace preference keeps its default.
        expect(getCollapsedWorkspaces()).toEqual(new Set(DEFAULT_COLLAPSED_WORKSPACES));
    });

    it('restores collapsed tabs across all six workspaces', () => {
        const collapsed = new Set([
            'workspace-tab:workspace:work',
            'workspace-tab:cognitive-lab:reasoning',
            'workspace-tab:agents:runtime',
            'workspace-tab:knowledge:library',
            'workspace-tab:engineering:architecture',
            'workspace-tab:administration:settings',
        ]);
        saveCollapsedSections(collapsed);
        expect(getCollapsedSections()).toEqual(collapsed);
    });

    it('recovers safely from malformed or incompatible stored values', () => {
        storage.setItem('mavis:sidebar:pinned', JSON.stringify({ unexpected: true }));
        storage.setItem('mavis:collapsedSections:v2', JSON.stringify({ unexpected: true }));
        storage.setItem('mavis:collapsedWorkspaces', JSON.stringify({ unexpected: true }));
        expect(getPinned()).toEqual([]);
        expect(getCollapsedSections()).toEqual(new Set());
    });

    it('filters invalid entries instead of leaking non-string IDs into UI state', () => {
        storage.setItem('mavis:sidebar:pinned', JSON.stringify(['dashboard', 7, null, 'chat']));
        storage.setItem('mavis:collapsedSections:v2', JSON.stringify(['tab-a', false, 'tab-b']));
        expect(getPinned()).toEqual(['dashboard', 'chat']);
        expect(getCollapsedSections()).toEqual(new Set(['tab-a', 'tab-b']));
    });
});

describe('recent path cleanup', () => {
    beforeEach(() => {
        values.clear();
        vi.stubGlobal('localStorage', storage);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('persists the pruned canonical history and emits an update only on change', () => {
        const events: string[] = [];
        const listener = (event: Event) => events.push(event.type);
        window.addEventListener(SIDEBAR_RECENT_UPDATED_EVENT, listener);
        saveRecentPaths(['/chat', '/plugin/removed', '/']);
        expect(getRecent()).toEqual(['/chat', '/plugin/removed', '/']);
        saveRecentPaths(['/chat', '/']);
        expect(getRecent()).toEqual(['/chat', '/']);
        expect(events).toEqual([SIDEBAR_RECENT_UPDATED_EVENT, SIDEBAR_RECENT_UPDATED_EVENT]);
        window.removeEventListener(SIDEBAR_RECENT_UPDATED_EVENT, listener);
    });
});
