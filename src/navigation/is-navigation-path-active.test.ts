import { describe, expect, it } from 'vitest';
import { isNavigationPathActive } from './is-navigation-path-active';

describe('isNavigationPathActive', () => {
    it('matches the route itself and nested destinations', () => {
        expect(isNavigationPathActive('/chat', '/chat')).toBe(true);
        expect(isNavigationPathActive('/chat/sessions/42', '/chat')).toBe(true);
    });
    it('does not match a route with a shared string prefix only', () => {
        expect(isNavigationPathActive('/chat-sessions', '/chat')).toBe(false);
    });
    it('does not treat the root as the parent of every route', () => {
        expect(isNavigationPathActive('/tasks', '/')).toBe(false);
        expect(isNavigationPathActive('/', '/')).toBe(true);
    });
});
