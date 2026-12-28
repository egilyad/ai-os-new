import { describe, expect, it } from 'vitest';
import { pruneQuickAccessRoutes, resolveQuickAccessRoutes } from './quick-access-routes';

describe('quick access route resolution', () => {
    const routePaths = {
        dashboard: '/',
        'component-registry': '/components',
        chat: '/chat',
    };

    it('resolves persisted route IDs to their canonical paths', () => {
        expect(resolveQuickAccessRoutes(['dashboard', 'component-registry', 'chat'], routePaths)).toEqual([
            { id: 'dashboard', path: '/' },
            { id: 'component-registry', path: '/components' },
            { id: 'chat', path: '/chat' },
        ]);
    });

    it('resolves recent canonical URLs saved by Command Palette', () => {
        expect(resolveQuickAccessRoutes(['/components', '/chat'], routePaths)).toEqual([
            { id: 'component-registry', path: '/components' },
            { id: 'chat', path: '/chat' },
        ]);
    });

    it('drops stale IDs and duplicate IDs or URLs from persisted quick access', () => {
        expect(resolveQuickAccessRoutes(['chat', '/chat', 'removed-route', 'chat'], routePaths)).toEqual([
            { id: 'chat', path: '/chat' },
        ]);
    });
});

describe('quick access cleanup', () => {
    const liveRoutes = { chat: '/chat', 'plugin:active.panel': '/plugin/active.panel' };

    it('removes unloaded plugin pins and keeps canonical IDs for live routes', () => {
        expect(pruneQuickAccessRoutes(['chat', 'plugin:removed.panel', 'plugin:active.panel'], liveRoutes, 'id'))
            .toEqual(['chat', 'plugin:active.panel']);
    });

    it('removes unloaded plugin history and canonicalizes live URLs', () => {
        expect(pruneQuickAccessRoutes(['/plugin/removed.panel', '/chat', '/plugin/active.panel'], liveRoutes, 'path'))
            .toEqual(['/chat', '/plugin/active.panel']);
    });
});
