import type { AdapterMessage, AdapterResponse } from './provider-adapter';

/**
 * Narrow, explicitly pinned execution boundary for KGD/EK experiment stages.
 * This contract does not perform provider selection, key resolution or pricing lookup.
 */
export type LlmExecutionStage = 'analyst' | 'judge' | 'claim-extraction';

export interface LlmExecutionRequest {
    executionId: string;
    missionId: string;
    stage: LlmExecutionStage;
    promptVersion: string;
    provider: string;
    model: string;
    messages: AdapterMessage[];
    signal?: AbortSignal;
}

export interface LlmExecutionPolicy {
    allowedProviders: Readonly<Record<string, readonly string[]>>;
    /** Unknown pricing must be rejected when this is true. */
    requireVerifiedPricing: boolean;
    /** Optional hard ceiling applied to the trusted pricing assessment. */
    maxEstimatedCostUsd?: number;
}

export interface LlmPricingAssessment {
    status: 'verified' | 'unknown';
    provider: string;
    model: string;
    estimatedCostUsd?: number;
    evidenceRef?: string;
    assessedAt?: string;
}

export type LlmExecutionPolicyFailure =
    | 'MISSING_EXECUTION_ID'
    | 'MISSING_MISSION_ID'
    | 'MISSING_PROMPT_VERSION'
    | 'MISSING_PROVIDER'
    | 'MISSING_MODEL'
    | 'PROVIDER_NOT_ALLOWED'
    | 'MODEL_NOT_ALLOWED'
    | 'ABORTED'
    | 'PRICING_UNKNOWN'
    | 'PRICING_IDENTITY_MISMATCH'
    | 'PRICING_EVIDENCE_MISSING'
    | 'PRICING_COST_INVALID'
    | 'COST_LIMIT_EXCEEDED';

export type LlmExecutionPreflight =
    | { allowed: true }
    | { allowed: false; reason: LlmExecutionPolicyFailure };

/**
 * Pure validation only. The caller must obtain pricingAssessment from a trusted
 * pricing source; this function does not establish that an arbitrary assessment is trustworthy.
 */
export function validateLlmExecutionRequest(
    request: LlmExecutionRequest,
    policy: LlmExecutionPolicy,
    pricingAssessment: LlmPricingAssessment,
): LlmExecutionPreflight {
    if (!request.executionId.trim()) return { allowed: false, reason: 'MISSING_EXECUTION_ID' };
    if (!request.missionId.trim()) return { allowed: false, reason: 'MISSING_MISSION_ID' };
    if (!request.promptVersion.trim()) return { allowed: false, reason: 'MISSING_PROMPT_VERSION' };
    if (!request.provider.trim()) return { allowed: false, reason: 'MISSING_PROVIDER' };
    if (!request.model.trim()) return { allowed: false, reason: 'MISSING_MODEL' };
    if (request.signal?.aborted) return { allowed: false, reason: 'ABORTED' };

    const allowedModels = policy.allowedProviders[request.provider];
    if (!allowedModels) return { allowed: false, reason: 'PROVIDER_NOT_ALLOWED' };
    if (!allowedModels.includes(request.model)) return { allowed: false, reason: 'MODEL_NOT_ALLOWED' };

    if (pricingAssessment.provider !== request.provider || pricingAssessment.model !== request.model) {
        return { allowed: false, reason: 'PRICING_IDENTITY_MISMATCH' };
    }
    if ((policy.requireVerifiedPricing || policy.maxEstimatedCostUsd !== undefined) && pricingAssessment.status !== 'verified') {
        return { allowed: false, reason: 'PRICING_UNKNOWN' };
    }
    if (pricingAssessment.status === 'verified' && !pricingAssessment.evidenceRef?.trim()) {
        return { allowed: false, reason: 'PRICING_EVIDENCE_MISSING' };
    }
    if ((policy.requireVerifiedPricing || policy.maxEstimatedCostUsd !== undefined) &&
        (pricingAssessment.estimatedCostUsd === undefined || !Number.isFinite(pricingAssessment.estimatedCostUsd) || pricingAssessment.estimatedCostUsd < 0)) {
        return { allowed: false, reason: 'PRICING_COST_INVALID' };
    }
    if (policy.maxEstimatedCostUsd !== undefined) {
        const cost = pricingAssessment.estimatedCostUsd;
        if (cost === undefined || !Number.isFinite(cost) || cost < 0) {
            return { allowed: false, reason: 'PRICING_COST_INVALID' };
        }
        if (cost > policy.maxEstimatedCostUsd) {
            return { allowed: false, reason: 'COST_LIMIT_EXCEEDED' };
        }
    }
    return { allowed: true };
}

export interface LlmExecutionProvenance {
    executionId: string;
    missionId: string;
    stage: LlmExecutionStage;
    promptVersion: string;
    requestedProvider: string;
    requestedModel: string;
    /** Adapter identity observed by the local registry boundary, not provider attestation. */
    adapterId: string;
    /** Whether provider/model identity is only requested or actually reported by the provider. */
    identityEvidence: 'requested-only' | 'provider-reported';
    /** Populate only when the provider adapter actually reports these values. */
    providerReportedProvider?: string;
    providerReportedModel?: string;
    mode: 'llm' | 'stub';
    pricing: LlmPricingAssessment;
    tokens?: number;
    latencyMs?: number;
    /** Optional opaque account boundary identifier; never store API keys or key material. */
    accountBoundaryId?: string;
}

export interface LlmExecutionResult {
    response: AdapterResponse;
    provenance: LlmExecutionProvenance;
}

export interface ILlmExecutionPort {
    /**
     * Implementations must require explicit provider/model and must not silently
     * substitute defaults or cross-provider fallbacks. Policy validation must
     * complete before credential resolution or network activity.
     */
    execute(
        request: LlmExecutionRequest,
        policy: LlmExecutionPolicy,
    ): Promise<LlmExecutionResult>;
}

export interface LlmExecutionIndependencePolicy {
    requireDistinctProvider: boolean;
    requireDistinctModel: boolean;
    requireDistinctAccountBoundary: boolean;
}

export type LlmExecutionIndependenceResult =
    | { independent: true }
    | {
          independent: false;
          reason:
              | 'PROVIDER_IDENTITY_UNKNOWN'
              | 'MODEL_IDENTITY_UNKNOWN'
              | 'SAME_PROVIDER'
              | 'SAME_MODEL'
              | 'ACCOUNT_BOUNDARY_UNKNOWN'
              | 'SAME_ACCOUNT_BOUNDARY';
      };

/** Compare observed execution provenance, never role names or prompt text. */
export function evaluateLlmExecutionIndependence(
    analyst: LlmExecutionProvenance,
    judge: LlmExecutionProvenance,
    policy: LlmExecutionIndependencePolicy,
): LlmExecutionIndependenceResult {
    if (policy.requireDistinctProvider) {
        if (analyst.identityEvidence !== 'provider-reported' || judge.identityEvidence !== 'provider-reported' ||
            !analyst.providerReportedProvider || !judge.providerReportedProvider) {
            return { independent: false, reason: 'PROVIDER_IDENTITY_UNKNOWN' };
        }
        if (analyst.providerReportedProvider === judge.providerReportedProvider) {
            return { independent: false, reason: 'SAME_PROVIDER' };
        }
    }
    if (policy.requireDistinctModel) {
        if (analyst.identityEvidence !== 'provider-reported' || judge.identityEvidence !== 'provider-reported' ||
            !analyst.providerReportedModel || !judge.providerReportedModel) {
            return { independent: false, reason: 'MODEL_IDENTITY_UNKNOWN' };
        }
        if (analyst.providerReportedModel === judge.providerReportedModel) {
            return { independent: false, reason: 'SAME_MODEL' };
        }
    }
    if (policy.requireDistinctAccountBoundary) {
        if (!analyst.accountBoundaryId || !judge.accountBoundaryId) {
            return { independent: false, reason: 'ACCOUNT_BOUNDARY_UNKNOWN' };
        }
        if (analyst.accountBoundaryId === judge.accountBoundaryId) {
            return { independent: false, reason: 'SAME_ACCOUNT_BOUNDARY' };
        }
    }
    return { independent: true };
}
