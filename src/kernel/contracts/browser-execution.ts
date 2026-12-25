/**
 * Browser execution contracts — B6.12.4.2.4.1.
 *
 * This file defines the trust boundary between Browser entrypoints, the
 * execution gate, and the transport-level BrowserUseService. It deliberately
 * has no dependency on service implementations.
 */

export type BrowserCapability =
    | 'browser.health.read'
    | 'browser.snapshot.read'
    | 'browser.page.read'
    | 'browser.ref.resolve'
    | 'browser.operation.inspect'
    | 'browser.navigate'
    | 'browser.link.activate'
    | 'browser.field.fill'
    | 'browser.extract.text'
    | 'browser.extract.table'
    | 'browser.extract.schema'
    | 'browser.raw.act'
    | 'browser.autonomous.execute'
    | 'computer.use'
    | 'browser.recovery.inspect'
    | 'browser.recovery.release';

/** Caller metadata comes from the Kernel execution path, never tool arguments. */
export interface BrowserExecutionCaller {
    agentId: string;
    runId: string;
    taskId?: string;
    invocationId: string;
}

/** Browser-owned identity. Generation changes whenever the trusted session context is fenced. */
export interface BrowserSessionIdentity {
    sessionId: string;
    generation: number;
}

export interface BrowserSessionRecord {
    sessionId: string;
    generation: number;
    status: 'active' | 'paused' | 'closed' | 'expired';
    agentId: string;
    createdAt: number;
    updatedAt: number;
    lastTransitionReason?: string;
}

export interface BrowserSessionRegistry {
    createOrGetActive(agentId: string): Promise<BrowserSessionRecord>;
    get(sessionId: string): Promise<BrowserSessionRecord | null>;
    getActiveForAgent(agentId: string): Promise<BrowserSessionRecord | null>;
    advanceGeneration(
        sessionId: string,
        expectedGeneration: number,
        reason: string,
    ): Promise<BrowserSessionRecord>;
    close(sessionId: string, reason: string): Promise<void>;
}

export interface BrowserExecutionIdentity {
    caller: BrowserExecutionCaller;
    browser: BrowserSessionIdentity;
}

export interface BrowserExecutionRequest {
    identity: BrowserExecutionIdentity;
    capability: BrowserCapability;
    args: Record<string, unknown>;
    signal?: AbortSignal;
}

export interface BrowserExecutionBinding {
    version: 1;
    capability: BrowserCapability;
    argsDigest: string;
    identity: BrowserExecutionIdentity;
}

export type BrowserAuthorization =
    | 'read'
    | 'human-approved'
    | 'delegated';

export interface BrowserExecutionGrant {
    version: 1;
    grantId: string;
    binding: BrowserExecutionBinding;
    authorization: BrowserAuthorization;
    issuedAt: number;
    expiresAt: number;
}

export interface BrowserExecutionEnvelope {
    version: 1;
    grantId: string;
    /** Stable 128-bit operation identity; cryptographically bound to this one mutation. */
    operationId: string;
    capability: BrowserCapability;
    argsDigest: string;
    agentId: string;
    runId: string;
    invocationId: string;
    sessionId: string;
    sessionGeneration: number;
    issuedAt: number;
    expiresAt: number;
    /** Proof produced and verified by the trusted grant authority. */
    proof: string;
}

export interface BrowserTaskExecutionRequest {
    identity: BrowserExecutionIdentity;
    task: string;
    taskDigest: string;
    allowedCapabilities: BrowserCapability[];
    allowedDomains: string[];
    maxSteps: number;
    timeoutMs: number;
    stopConditions: string[];
    signal?: AbortSignal;
}

export interface BrowserTaskGrant {
    version: 1;
    taskGrantId: string;
    identity: BrowserExecutionIdentity;
    taskDigest: string;
    allowedCapabilities: BrowserCapability[];
    allowedDomains: string[];
    maxSteps: number;
    remainingSteps: number;
    issuedAt: number;
    expiresAt: number;
    stopConditions: string[];
}

export type BrowserGrantStatus = 'issued' | 'consumed' | 'revoked' | 'expired';

export interface BrowserExecutionGrantStore {
    issue(grant: BrowserExecutionGrant): Promise<void>;
    consume(input: {
        grantId: string;
        expectedDigest: string;
        expectedIdentity: BrowserExecutionIdentity;
        now: number;
    }): Promise<BrowserExecutionGrant>;
    revoke(grantId: string, reason: string): Promise<void>;
    get(grantId: string): Promise<{
        grant: BrowserExecutionGrant;
        status: BrowserGrantStatus;
    } | null>;
}

export interface BrowserExecutionGate {
    authorize(request: BrowserExecutionRequest): Promise<BrowserExecutionGrant>;
    /** Atomically consumes the grant and returns its signed Sidecar envelope. */
    consume(
        grant: BrowserExecutionGrant,
        actual: BrowserExecutionRequest,
    ): Promise<BrowserExecutionEnvelope>;
    revoke(grantId: string, reason: string): Promise<void>;

    authorizeTask(request: BrowserTaskExecutionRequest): Promise<BrowserTaskGrant>;
    /** Decrements the task budget and issues a one-operation child envelope. */
    consumeTaskStep(
        taskGrant: BrowserTaskGrant,
        step: BrowserExecutionRequest,
    ): Promise<BrowserExecutionEnvelope>;
    revokeTask(taskGrantId: string, reason: string): Promise<void>;
}


/**
 * Evidence returned only by the trusted AGEMS adapter after an atomic,
 * binding-aware claim. UI-provided approval IDs or status flags are not
 * evidence until this port has validated and consumed the approval.
 */
export interface BrowserApprovalClaim {
    approvalRequestId: number;
    agentId: string;
    toolName: string;
    inputDigest: string;
    resolvedBy: string;
    claimedAt: number;
}

/** Narrow adapter over AgemsApprovalService; never implemented in React UI. */
export interface BrowserApprovalClaimPort {
    claimBound(input: {
        approvalRequestId: number;
        expectedAgentId: string;
        expectedToolName: string;
        expectedInputDigest: string;
        now: number;
    }): Promise<BrowserApprovalClaim>;
}

export interface BrowserGrantIssueRequest {
    request: BrowserExecutionRequest;
    /** Required for capabilities whose policy requires human approval. */
    approvalRequestId?: number;
    /** Digest of the exact approval payload, computed by the trusted Kernel. */
    approvalInputDigest?: string;
}

export interface VerifiedBrowserExecution {
    grantId: string;
    identity: BrowserExecutionIdentity;
    capability: BrowserCapability;
    argsDigest: string;
    authorization: BrowserAuthorization;
    verifiedAt: number;
}

/**
 * Trust-boundary port implemented by a privileged local authority process.
 * Signing keys and durable replay state must never be exposed to browser JS.
 */
export interface BrowserGrantAuthority {
    issue(input: BrowserGrantIssueRequest): Promise<BrowserExecutionEnvelope>;
    verifyAndConsume(input: {
        envelope: BrowserExecutionEnvelope;
        actual: BrowserExecutionRequest;
    }): Promise<VerifiedBrowserExecution>;
    revoke(grantId: string, reason: string): Promise<void>;
}

/** Stable, transport-independent result returned by the execution facade. */
export interface BrowserExecutionResult {
    ok: boolean;
    operationId?: string;
    via: 'sidecar' | 'gateway';
    output: string;
    screenshot?: string;
    actions?: unknown;
    finalState?: unknown;
}

export interface BrowserExecutionFacade {
    executeTask(
        request: BrowserTaskExecutionRequest,
    ): Promise<BrowserExecutionResult>;

    executeAction(
        request: BrowserExecutionRequest & {
            action: string;
            params: Record<string, unknown>;
        },
    ): Promise<BrowserExecutionResult>;

    snapshot(
        request: BrowserExecutionRequest,
    ): Promise<unknown>;

    readPage(
        request: BrowserExecutionRequest,
    ): Promise<unknown>;

    resolveRef(
        request: BrowserExecutionRequest,
    ): Promise<unknown>;

    inspectOperation(
        request: BrowserExecutionRequest & { operationId: string },
    ): Promise<string>;
}
