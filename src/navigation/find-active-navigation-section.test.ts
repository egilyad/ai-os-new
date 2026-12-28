import { describe, expect, it } from 'vitest';
import { findActiveNavigationSectionId } from './find-active-navigation-section';

const sections = [
    { id: 'workspace-tab:workspace:work', items: [{ id: 'projects', path: '/projects' }] },
    { id: 'workspace-tab:agents:runtime', items: [{ id: 'agents', path: '/agents' }] },
] as const;

describe('findActiveNavigationSectionId', () => {
    it('resolves an exact route to its owning section', () => {
        expect(findActiveNavigationSectionId(sections, 'projects', '/projects'))
            .toBe('workspace-tab:workspace:work');
    });

    it('keeps the owning section expanded on nested destinations', () => {
        expect(findActiveNavigationSectionId(sections, 'projects', '/projects/42/overview'))
            .toBe('workspace-tab:workspace:work');
    });

    it('falls back to the active route ID when the URL differs from its canonical path', () => {
        expect(findActiveNavigationSectionId(sections, 'agents', '/agent-directory'))
            .toBe('workspace-tab:agents:runtime');
    });

    it('returns undefined when no section owns the active route', () => {
        expect(findActiveNavigationSectionId(sections, 'unknown', '/unknown'))
            .toBeUndefined();
    });
});
