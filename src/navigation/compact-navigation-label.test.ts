import { describe, expect, it } from 'vitest';
import { getCompactNavigationLabel } from './compact-navigation-label';

describe('compact navigation context labels', () => {
    it('keeps workspace, tab, and route context in the tooltip and accessible name', () => {
        expect(getCompactNavigationLabel('Agents', 'Runtime', 'Agent Directory'))
            .toBe('Agents · Runtime · Agent Directory');
    });

    it('omits empty hierarchy levels without duplicate separators', () => {
        expect(getCompactNavigationLabel('', 'Knowledge', 'Library'))
            .toBe('Knowledge · Library');
    });
});
