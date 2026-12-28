import { describe, expect, it } from 'vitest';
import { getNavigationItemPath } from './get-navigation-item-path';

describe('navigation item destination', () => {
    it('uses the explicit canonical path instead of deriving a path from the ID', () => {
        expect(getNavigationItemPath({ id: 'component-registry', path: '/components' })).toBe('/components');
    });

    it('keeps the dashboard at the application root', () => {
        expect(getNavigationItemPath({ id: 'dashboard', path: '/' })).toBe('/');
    });

    it('preserves dynamic plugin deep links as canonical destinations', () => {
        expect(getNavigationItemPath({ id: 'plugin:demo.panel', path: '/plugin/demo.panel' })).toBe('/plugin/demo.panel');
    });

    it('normalizes fallback paths for items without an explicit path', () => {
        expect(getNavigationItemPath({ id: 'chat' })).toBe('/chat');
    });
});
