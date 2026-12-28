/**
 * Reviewed execution capabilities for routes shown in the public Web/Mobile demo.
 *
 * This registry is intentionally separate from navigation placement: where a route
 * appears says nothing about whether its operational panel is safe to execute.
 */
export type RuntimeProfile = 'local' | 'demo';

export type DemoPresentation =
    | 'interactive-mock'
    | 'read-only'
    | 'empty-state'
    | 'local-only-info';

export type RouteRequirement =
    | 'browser'
    | 'node-process'
    | 'local-filesystem'
    | 'local-host-bridge'
    | 'provider-credentials';

export type DemoDataPolicy = 'empty' | 'synthetic';

export interface RouteCapability {
    /** Profiles in which the operational route may be mounted. */
    profiles: readonly RuntimeProfile[];
    /** Concrete runtime capabilities required by the operational route. */
    requirements: readonly RouteRequirement[];
    demoPresentation: DemoPresentation;
    /** Demo data must be empty or explicitly synthetic. */
    demoDataPolicy: DemoDataPolicy;
    /** Required when the route is intentionally unavailable in the demo. */
    reason?: string;
    /** Optional screenshot captured from the real local panel. */
    screenshot?: string;
}

export type RouteCapabilityDecision =
    | { allowed: true; profile: RuntimeProfile; presentation: 'operational' | Exclude<DemoPresentation, 'local-only-info'>; capability: RouteCapability }
    | { allowed: false; profile: RuntimeProfile; presentation: 'local-only-info'; reason: string; capability?: RouteCapability };

const DEMO_UNAVAILABLE = 'This panel has not been reviewed for the public demo yet.';

/**
 * Deliberately empty until individual panels pass dependency and side-effect review.
 * Adding a route here is an explicit security/product decision.
 */
export const ROUTE_CAPABILITIES: Readonly<Record<string, RouteCapability>> = Object.freeze({});

export function resolveRouteCapability(
    profile: RuntimeProfile,
    routeId: string,
    registry: Readonly<Record<string, RouteCapability>> = ROUTE_CAPABILITIES,
): RouteCapabilityDecision {
    const capability = registry[routeId];

    // The local application retains its existing routing behavior.
    if (profile === 'local') {
        return {
            allowed: true,
            profile,
            presentation: 'operational',
            capability: capability ?? {
                profiles: ['local'],
                requirements: [],
                demoPresentation: 'local-only-info',
                demoDataPolicy: 'empty',
            },
        };
    }

    if (!capability) {
        const reason = routeId.startsWith('plugin:')
            ? 'Plugin panels are disabled in the public demo unless explicitly reviewed.'
            : DEMO_UNAVAILABLE;
        return { allowed: false, profile, presentation: 'local-only-info', reason };
    }

    if (!capability.profiles.includes('demo')) {
        return {
            allowed: false,
            profile,
            presentation: 'local-only-info',
            reason: capability.reason ?? 'This panel is available only in the local application.',
            capability,
        };
    }

    if (capability.demoPresentation === 'local-only-info') {
        return {
            allowed: false,
            profile,
            presentation: 'local-only-info',
            reason: capability.reason ?? 'This panel requires the local application.',
            capability,
        };
    }

    if (capability.demoDataPolicy !== 'empty' && capability.demoDataPolicy !== 'synthetic') {
        return { allowed: false, profile, presentation: 'local-only-info', reason: DEMO_UNAVAILABLE, capability };
    }

    const unsupportedRequirements = capability.requirements.filter((item) => item !== 'browser');
    if (unsupportedRequirements.length > 0) {
        return {
            allowed: false,
            profile,
            presentation: 'local-only-info',
            reason: `The demo cannot provide these runtime requirements: ${unsupportedRequirements.join(', ')}.`,
            capability,
        };
    }

    return {
        allowed: true,
        profile,
        presentation: capability.demoPresentation,
        capability,
    };
}
