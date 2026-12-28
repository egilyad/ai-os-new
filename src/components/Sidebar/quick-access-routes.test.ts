import { describe, expect, it } from 'vitest';
import { resolveQuickAccessRoutes } from './quick-access-routes';

describe('quick access route resolution', () => {
    const routePaths = {
        dashboard: '/',
        'component-registry': '/components',
        chat: '/chat',
    };

    it('resolves route IDs to their canonical paths', () => {
        expect(resolveQuickAccessRoutes(['dashboard', 'component-registry', 'chat'], routePaths)).toEqual([
            { id: 'dashboard', path: '/' },
            { id: 'component-registry', path: '/components' },
            { id: 'chat', path: '/chat' },
        ]);
    });

    it('drops stale IDs and duplicate entries from persisted quick access', () => {
        expect(resolveQuickAccessRoutes(['chat', 'removed-route', 'chat'], routePaths)).toEqual([
            { id: 'chat', path: '/chat' },
        ]);
    });
});
