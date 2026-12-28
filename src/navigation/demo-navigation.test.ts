import { describe, expect, it } from 'vitest';
import { buildDemoNavigation } from './demo-navigation';

describe('buildDemoNavigation', () => {
    it('preserves workspace and tab structure without importing operational routes', () => {
        const result = buildDemoNavigation([
            { workspaceId: 'workspace', tabId: 'home', label: 'Home', features: [
                { id: 'dashboard', kind: 'static-route', path: '/' },
                { id: 'assistant', kind: 'static-route', path: '/assistant' },
            ] },
            { workspaceId: 'cognitive-lab', tabId: 'debates', label: 'Debates', features: [
                { id: 'debate', kind: 'static-route', path: '/debate' },
            ] },
        ]);
        expect(result).toHaveLength(2);
        expect(result[0].tabs[0].items.map((item) => item.id)).toEqual(['dashboard', 'assistant']);
        expect(result[0].itemCount).toBe(2);
        expect(result[1].id).toBe('cognitive-lab');
    });

    it('includes a non-operational plugin catalog placeholder in Administration', () => {
        const result = buildDemoNavigation();
        const integrations = result.find((workspace) => workspace.id === 'administration')
            ?.tabs.find((tab) => tab.id === 'integrations');
        expect(integrations?.items).toContainEqual({
            id: 'plugin:catalog',
            path: null,
            kind: 'plugin-placeholder',
        });
    });

    it('accounts for every placement only once across the complete demo navigation', () => {
        const result = buildDemoNavigation();
        const ids = result.flatMap((workspace) => workspace.tabs.flatMap((tab) => tab.items.map((item) => item.id)));
        expect(new Set(ids).size).toBe(ids.length);
        expect(result.map((workspace) => workspace.id)).toEqual([
            'workspace', 'cognitive-lab', 'agents', 'knowledge', 'engineering', 'administration',
        ]);
    });

    it('does not duplicate an item within the same workspace and tab', () => {
        const result = buildDemoNavigation([
            { workspaceId: 'workspace', tabId: 'home', label: 'Home', features: [
                { id: 'dashboard', kind: 'static-route', path: '/' },
                { id: 'dashboard', kind: 'static-route', path: '/' },
            ] },
        ]);
        expect(result[0].tabs[0].items).toHaveLength(1);
        expect(result[0].itemCount).toBe(1);
    });
});
