/** Shared protocol contracts. These types do not themselves authorize execution. */

export type TrustedActorType = 'user' | 'agent' | 'system';
export type ExecutionCapabilityKind = 'local' | 'mcp' | 'plugin' | 'browser' | 'computer';
export type ExecutionRisk = 'low' | 'medium' | 'high';
export type ExecutionPolicyDecision = 'allow' | 'ask' | 'deny';
export type ExecutionGrantAlgorithm = 'Ed25519' | 'HMAC-SHA256';

export interface TrustedCallerContext {
    subjectId: string;
    tenantId: string;
    actor: { id: string; type: TrustedActorType };
    deviceId: string;
    sessionId: string;
    sessionGeneration: number;
    runtimeId: string;
    runId: string;
    invocationId: string;
    issuedAt: number;
    expiresAt: number;
}

export interface CapabilityDescriptor {
    id: string;
    version: number;
    kind: ExecutionCapabilityKind;
    executorId: string;
    enabled: boolean;
    inputSchema: Record<string, unknown>;
    risk: ExecutionRisk;
}

export interface UnifiedExecutionRequest {
    executionId: string;
    caller: TrustedCallerContext;
    capabilityId: string;
    resource: string;
    operationId: string;
    payloadDigest: string;
    parentExecutionId?: string;
}

export interface ExecutionGrantV2 {
    protocol: 'superagents.execution-grant';
    version: 2;
    grantId: string;
    issuer: string;
    audience: string;
    executionId: string;
    bindingDigest: string;
    payloadDigest: string;
    capabilityId: string;
    resource: string;
    operationId: string;
    subjectId: string;
    tenantId: string;
    actorId: string;
    actorType: TrustedActorType;
    deviceId: string;
    runtimeId: string;
    runId: string;
    invocationId: string;
    sessionId: string;
    sessionGeneration: number;
    issuedAt: number;
    expiresAt: number;
    nonce: string;
    keyId: string;
    algorithm: ExecutionGrantAlgorithm;
    /** Base64url-encoded signature over the domain-separated canonical unsigned grant envelope. */
    signature: string;
}

export interface ApprovalEvidence {
    approvalId: string;
    bindingDigest: string;
    resolverPrincipal: string;
    resolvedAt: number;
    expiresAt: number;
    consumedAt: number;
}

export type SecurityExecutionState =
    | 'requested' | 'identity_resolved' | 'authorized' | 'approval_requested'
    | 'approved' | 'grant_issued' | 'claimed' | 'executing' | 'completed'
    | 'denied' | 'uncertain';

export interface SecurityExecutionEvent {
    eventId: string;
    executionId: string;
    operationId: string;
    sequence: number;
    state: SecurityExecutionState;
    timestamp: number;
    subjectId: string;
    tenantId: string;
    actorId: string;
    sessionId: string;
    sessionGeneration: number;
    capabilityId: string;
    executorId: string;
    grantId?: string;
    approvalId?: string;
    reasonCode?: string;
    previousEventHash?: string;
    eventHash: string;
}

export interface ExecutionResult {
    executionId: string;
    status: 'completed' | 'denied' | 'uncertain';
    outputDigest?: string;
    reasonCode?: string;
}

export type TrustedExecutionFailureCode =
    | 'INVALID_SIGNATURE' | 'UNKNOWN_KEY' | 'WRONG_AUDIENCE' | 'EXPIRED'
    | 'NOT_YET_VALID' | 'REPLAYED' | 'SESSION_REVOKED' | 'SESSION_MISMATCH'
    | 'GENERATION_STALE' | 'TENANT_MISMATCH' | 'CALLER_MISMATCH'
    | 'CAPABILITY_DENIED' | 'RESOURCE_MISMATCH' | 'PAYLOAD_DIGEST_MISMATCH'
    | 'APPROVAL_MISMATCH' | 'GRANT_CONSUMED' | 'REPLAY_STORE_UNAVAILABLE';
