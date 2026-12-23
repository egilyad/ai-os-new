import { describe, expect, it, vi } from 'vitest';
import { buildAllowlistedRuntimeConfigReport } from './RuntimeConfigInspection';

vi.mock('../kernel/instances/infra', () => ({
    CONFIG: { services: { memory: { providerEmbeddings: {} } } },
}));
vi.mock('../kernel/instances/services-core', () => ({
    routerService: {},
    settingsService: {},
}));
vi.mock('../kernel/runtime', () => ({
    runtime: { isReady: () => false, getPhase: () => 'loading' },
}));

describe('buildAllowlistedRuntimeConfigReport', () => {
    it('keeps only allowlisted runtime metadata and explicitly marks role assignments unknown', () => {
        const report = buildAllowlistedRuntimeConfigReport({
            ready: true,
            phase: 'ready',
            capturedAt: '2026-12-21T12:00:00.000Z',
            embeddingConfig: {
                enabled: true,
                provider: 'gemini',
                model: 'embedding-model',
                dimensions: 768,
                apiKey: 'must-not-appear',
                baseUrl: 'https://user:password@example.test?token=secret',
            },
            savedSettings: {
                fallbackEnabled: true,
                fallbackChains: {
                    default: [{ provider: 'gemini', model: 'chat-model', apiKey: 'secret' }],
                },
                modelDowngradeChains: { 'chat-model': ['fallback-model'] },
                apiKey: 'must-not-appear',
            },
            routingSnapshot: {
                activeProfile: 'balanced',
                weightProfiles: { balanced: {}, fast: {} },
                credential: 'must-not-appear',
            },
        });

        expect(report.embeddings).toMatchObject({
            source: 'EFFECTIVE_IN_MEMORY_CONFIG',
            enabled: true,
            provider: 'gemini',
            model: 'embedding-model',
            dimensions: 768,
            status: 'CONFIGURED',
        });
        expect(report.fallback.chains.default).toEqual([
            { provider: 'gemini', model: 'chat-model' },
        ]);
        expect(report.routing).toMatchObject({
            source: 'ROUTER_POLICY_SNAPSHOT',
            activeProfile: 'balanced',
            weightProfiles: ['balanced', 'fast'],
        });
        expect(report.roles.analyst.status).toBe('NOT_VERIFIED');
        expect(report.roles.judge.status).toBe('NOT_VERIFIED');
        expect(report.safety).toEqual({
            secretsIncluded: false,
            networkRequestsMade: false,
            providerCallsMade: false,
            credentialResolutionAttempted: false,
        });
        expect(JSON.stringify(report)).not.toContain('must-not-appear');
        expect(JSON.stringify(report)).not.toContain('password');
        expect(JSON.stringify(report)).not.toContain('"secret"');
    });

    it('does not claim unavailable data is verified', () => {
        const report = buildAllowlistedRuntimeConfigReport({
            ready: false,
            phase: 'loading',
        });

        expect(report.embeddings.status).toBe('UNAVAILABLE');
        expect(report.fallback.source).toBe('UNAVAILABLE');
        expect(report.routing.source).toBe('UNAVAILABLE');
        expect(report.runtime.ready).toBe(false);
    });

    it('does not mistake the lazy-service fallback object for saved settings', () => {
        const report = buildAllowlistedRuntimeConfigReport({
            ready: true,
            phase: 'ready',
            savedSettings: { theme: 'dark', language: 'en' },
        });

        expect(report.fallback.source).toBe('UNAVAILABLE');
        expect(report.fallback.enabled).toBeNull();
    });

    it('labels disabled embeddings separately from unavailable configuration', () => {
        const report = buildAllowlistedRuntimeConfigReport({
            ready: true,
            phase: 'ready',
            embeddingConfig: { enabled: false, provider: 'gemini', model: 'embedding-model' },
        });

        expect(report.embeddings.status).toBe('DISABLED');
    });
});
