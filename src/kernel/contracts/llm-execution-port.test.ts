import { describe, expect, it } from 'vitest';
import {
    evaluateLlmExecutionIndependence,
    validateLlmExecutionRequest,
    type LlmExecutionPolicy,
    type LlmExecutionProvenance,
    type LlmExecutionRequest,
    type LlmPricingAssessment,
} from './llm-execution-port';

const request: LlmExecutionRequest = {
    executionId: 'exec-1',
    missionId: 'mission-1',
    stage: 'analyst',
    promptVersion: 'kgd-analyst-v1',
    provider: 'gemini',
    model: 'gemini-approved',
    messages: [{ role: 'user', content: 'test' }],
};

const policy: LlmExecutionPolicy = {
    allowedProviders: { gemini: ['gemini-approved'], groq: ['groq-approved'] },
    requireVerifiedPricing: true,
    maxEstimatedCostUsd: 0,
};

const verifiedPricing: LlmPricingAssessment = {
    status: 'verified',
    provider: 'gemini',
    model: 'gemini-approved',
    estimatedCostUsd: 0,
    evidenceRef: 'pricing-catalog:revision-1',
};

describe('validateLlmExecutionRequest', () => {
    it('allows only an explicitly pinned provider/model with matching verified pricing', () => {
        expect(validateLlmExecutionRequest(request, policy, verifiedPricing)).toEqual({ allowed: true });
    });

    it('rejects a provider outside the allowlist without substituting another provider', () => {
        expect(validateLlmExecutionRequest(
            { ...request, provider: 'openrouter' },
            policy,
            { ...verifiedPricing, provider: 'openrouter' },
        )).toEqual({ allowed: false, reason: 'PROVIDER_NOT_ALLOWED' });
    });

    it('rejects a model outside the selected provider allowlist', () => {
        expect(validateLlmExecutionRequest(
            { ...request, model: 'unlisted-model' },
            policy,
            { ...verifiedPricing, model: 'unlisted-model' },
        )).toEqual({ allowed: false, reason: 'MODEL_NOT_ALLOWED' });
    });

    it('fails closed when pricing is unknown and verified pricing is required', () => {
        expect(validateLlmExecutionRequest(
            request,
            policy,
            { status: 'unknown', provider: 'gemini', model: 'gemini-approved' },
        )).toEqual({ allowed: false, reason: 'PRICING_UNKNOWN' });
    });

    it('rejects pricing evidence for a different provider/model', () => {
        expect(validateLlmExecutionRequest(
            request,
            policy,
            { ...verifiedPricing, model: 'different-model' },
        )).toEqual({ allowed: false, reason: 'PRICING_IDENTITY_MISMATCH' });
    });

    it('rejects a cost above the configured ceiling', () => {
        expect(validateLlmExecutionRequest(
            request,
            { ...policy, maxEstimatedCostUsd: 0.01 },
            { ...verifiedPricing, estimatedCostUsd: 0.02 },
        )).toEqual({ allowed: false, reason: 'COST_LIMIT_EXCEEDED' });
    });

    it('rejects an already-aborted request before dispatch', () => {
        const controller = new AbortController();
        controller.abort();
        expect(validateLlmExecutionRequest(
            { ...request, signal: controller.signal },
            policy,
            verifiedPricing,
        )).toEqual({ allowed: false, reason: 'ABORTED' });
    });

    it('requires evidence reference for a verified pricing assessment', () => {
        expect(validateLlmExecutionRequest(
            request,
            policy,
            { ...verifiedPricing, evidenceRef: ' ' },
        )).toEqual({ allowed: false, reason: 'PRICING_EVIDENCE_MISSING' });
    });
});

const provenance = (overrides: Partial<LlmExecutionProvenance> = {}): LlmExecutionProvenance => ({
    executionId: 'exec',
    missionId: 'mission',
    stage: 'analyst',
    promptVersion: 'v1',
    requestedProvider: 'gemini',
    requestedModel: 'model-a',
    adapterId: 'gemini-adapter',
    mode: 'llm',
    identityEvidence: 'provider-reported',
    providerReportedProvider: 'gemini',
    providerReportedModel: 'model-a',
    pricing: verifiedPricing,
    ...overrides,
});

describe('evaluateLlmExecutionIndependence', () => {
    it('does not treat role labels as independence when provider is the same', () => {
        expect(evaluateLlmExecutionIndependence(
            provenance({ stage: 'analyst' }),
            provenance({ stage: 'judge', requestedModel: 'model-b', providerReportedModel: 'model-b' }),
            { requireDistinctProvider: true, requireDistinctModel: false, requireDistinctAccountBoundary: false },
        )).toEqual({ independent: false, reason: 'SAME_PROVIDER' });
    });

    it('requires account-boundary evidence when policy demands it', () => {
        expect(evaluateLlmExecutionIndependence(
            provenance(),
            provenance({ stage: 'judge', requestedProvider: 'groq', requestedModel: 'model-b', providerReportedProvider: 'groq', providerReportedModel: 'model-b' }),
            { requireDistinctProvider: true, requireDistinctModel: true, requireDistinctAccountBoundary: true },
        )).toEqual({ independent: false, reason: 'ACCOUNT_BOUNDARY_UNKNOWN' });
    });

    it('accepts distinct provider, model and account boundary when required', () => {
        expect(evaluateLlmExecutionIndependence(
            provenance({ accountBoundaryId: 'acct-a' }),
            provenance({
                stage: 'judge',
                requestedProvider: 'groq',
                requestedModel: 'model-b',
                providerReportedProvider: 'groq',
                providerReportedModel: 'model-b',
                accountBoundaryId: 'acct-b',
            }),
            { requireDistinctProvider: true, requireDistinctModel: true, requireDistinctAccountBoundary: true },
        )).toEqual({ independent: true });
    });
});


describe('independence evidence requirements', () => {
    it('does not infer independent providers from different requested providers', () => {
        expect(evaluateLlmExecutionIndependence(
            provenance({ identityEvidence: 'requested-only', providerReportedProvider: undefined }),
            provenance({ stage: 'judge', requestedProvider: 'groq', identityEvidence: 'requested-only', providerReportedProvider: undefined }),
            { requireDistinctProvider: true, requireDistinctModel: false, requireDistinctAccountBoundary: false },
        )).toEqual({ independent: false, reason: 'PROVIDER_IDENTITY_UNKNOWN' });
    });

    it('requires a priced estimate when a hard cost ceiling is configured', () => {
        expect(validateLlmExecutionRequest(
            request,
            { ...policy, requireVerifiedPricing: false, maxEstimatedCostUsd: 0.01 },
            { status: 'unknown', provider: 'gemini', model: 'gemini-approved' },
        )).toEqual({ allowed: false, reason: 'PRICING_COST_INVALID' });
    });
});
