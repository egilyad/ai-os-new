import { describe, expect, it } from 'vitest';
import { buildNavigationSearchText } from './navigation-search';

describe('navigation search corpus', () => {
    it('includes route identity, canonical path, workspace and tab context', () => {
        const corpus = buildNavigationSearchText(
            'System Health',
            'system-health',
            '/system-health',
            'Engineering',
            'Observability',
        );
        expect(corpus).toContain('engineering');
        expect(corpus).toContain('observability');
        expect(corpus).toContain('/system-health');
        expect(corpus).toContain('system-health');
    });

    it('ignores empty optional values and normalizes case', () => {
        expect(buildNavigationSearchText('  Agents  ', undefined, '', 'Runtime')).toBe('  agents   runtime');
    });
});
