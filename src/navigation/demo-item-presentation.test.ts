import { describe, expect, it } from 'vitest';
import { buildDemoNavigation } from './demo-navigation';
import { getDemoItemPresentation } from './demo-item-presentation';

describe('public Demo item presentation status', () => {
    it('assigns an explicit safe presentation status to every navigation item', () => {
        const items = buildDemoNavigation().flatMap((workspace) =>
            workspace.tabs.flatMap((tab) => tab.items),
        );
        expect(items).toHaveLength(282);
        expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
        for (const item of items) {
            const presentation = getDemoItemPresentation(item);
            expect(presentation.label.length).toBeGreaterThan(0);
            expect(presentation.description.length).toBeGreaterThan(20);
        }
    });

    it('marks Wiki and component passports as curated read-only content', () => {
        expect(getDemoItemPresentation({ id: 'wiki', path: null, kind: 'static-route' }).status).toBe('curated-read-only');
        expect(getDemoItemPresentation({ id: 'component-registry', path: null, kind: 'component-passport' }).status).toBe('curated-read-only');
    });

    it('marks the plugin catalog as disabled, not operational', () => {
        const result = getDemoItemPresentation({ id: 'plugin:catalog', path: null, kind: 'plugin-placeholder' });
        expect(result.status).toBe('disabled-placeholder');
        expect(result.label).toContain('Disabled');
    });

    it('keeps routes and generated techniques informational in the public explorer', () => {
        expect(getDemoItemPresentation({ id: 'assistant', path: '/assistant', kind: 'static-route' }).status).toBe('local-only-info');
        expect(getDemoItemPresentation({ id: 'cross-examination', path: null, kind: 'generated-technique' }).status).toBe('local-only-info');
    });
});
