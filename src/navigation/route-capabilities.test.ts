import { describe, expect, it } from 'vitest';
import { resolveRouteCapability, type RouteCapability } from './route-capabilities';

const approved: RouteCapability = {
    profiles: ['local', 'demo'],
    requirements: ['browser'],
    demoPresentation: 'read-only',
    demoDataPolicy: 'synthetic',
};

describe('resolveRouteCapability', () => {
    it('preserves operational routing in the local profile for unclassified routes', () => {
        const decision = resolveRouteCapability('local', 'unreviewed-panel');
        expect(decision.allowed).toBe(true);
        expect(decision.presentation).toBe('operational');
    });

    it('fails closed for unclassified routes in the demo profile', () => {
        const decision = resolveRouteCapability('demo', 'unreviewed-panel');
        expect(decision.allowed).toBe(false);
        expect(decision.presentation).toBe('local-only-info');
    });

    it('allows a reviewed browser-only route with synthetic data', () => {
        const decision = resolveRouteCapability('demo', 'catalog', { catalog: approved });
        expect(decision.allowed).toBe(true);
        expect(decision.presentation).toBe('read-only');
    });

    it('denies plugin routes unless explicitly reviewed', () => {
        const decision = resolveRouteCapability('demo', 'plugin:external-panel');
        expect(decision.allowed).toBe(false);
        if (!decision.allowed) expect(decision.reason).toContain('Plugin panels are disabled');
    });

    it('denies routes requiring local processes, filesystem, host bridge, or credentials', () => {
        for (const requirement of ['node-process', 'local-filesystem', 'local-host-bridge', 'provider-credentials'] as const) {
            const decision = resolveRouteCapability('demo', 'local-panel', {
                'local-panel': { ...approved, requirements: [requirement] },
            });
            expect(decision.allowed).toBe(false);
            if (!decision.allowed) expect(decision.reason).toContain(requirement);
        }
    });

    it('denies a route marked local-only even if demo is listed', () => {
        const decision = resolveRouteCapability('demo', 'local-only', {
            'local-only': {
                ...approved,
                demoPresentation: 'local-only-info',
                reason: 'Needs desktop runtime.',
            },
        });
        expect(decision.allowed).toBe(false);
        if (!decision.allowed) expect(decision.reason).toBe('Needs desktop runtime.');
    });

    it('denies demo routes without an explicit empty or synthetic data policy', () => {
        const decision = resolveRouteCapability('demo', 'unsafe-data', {
            'unsafe-data': { ...approved, demoDataPolicy: 'live' as RouteCapability['demoDataPolicy'] },
        });
        expect(decision.allowed).toBe(false);
    });
});
