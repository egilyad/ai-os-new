import { describe, expect, it } from 'vitest';
import { getSidebarSectionContentId } from './sidebar-accessibility';

describe('sidebar section accessibility IDs', () => {
    it('returns a stable, selector-safe target for each workspace tab', () => {
        const first = getSidebarSectionContentId('cognitive-lab', 'workspace-tab:cognitive-lab:reasoning');
        const second = getSidebarSectionContentId('engineering', 'workspace-tab:engineering:observability');

        expect(first).toBe('sidebar-section-content-cognitive-lab-workspace-tab-cognitive-lab-reasoning');
        expect(second).toBe('sidebar-section-content-engineering-workspace-tab-engineering-observability');
        expect(first).not.toBe(second);
        expect(first).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]*$/);
    });
});
