import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCollapsedSections, getPinned, saveCollapsedSections, savePinned } from './sidebar-utils';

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

    it('restores pinned navigation items from storage', () => {
        savePinned(['dashboard', 'chat']);
        // A fresh getter call models a component remount or page reload.
        expect(getPinned()).toEqual(['dashboard', 'chat']);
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
        storage.setItem('mavis:collapsedSections', JSON.stringify({ unexpected: true }));
        expect(getPinned()).toEqual([]);
        expect(getCollapsedSections()).toEqual(new Set());
    });

    it('filters invalid entries instead of leaking non-string IDs into UI state', () => {
        storage.setItem('mavis:sidebar:pinned', JSON.stringify(['dashboard', 7, null, 'chat']));
        storage.setItem('mavis:collapsedSections', JSON.stringify(['tab-a', false, 'tab-b']));
        expect(getPinned()).toEqual(['dashboard', 'chat']);
        expect(getCollapsedSections()).toEqual(new Set(['tab-a', 'tab-b']));
    });
});
