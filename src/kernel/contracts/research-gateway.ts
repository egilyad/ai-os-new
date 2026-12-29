import type { ResearchSource, SourceCategory } from './research-engine';

/**
 * Stable transport contract shared by the local Research Engine and the
 * optional Cloudflare Research Gateway. Wire payloads are untrusted until
 * validated by the gateway client.
 */
export type ResearchGatewayErrorCode =
    | 'BAD_INPUT'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'NEED_SETUP'
    | 'NEED_LOGIN'
    | 'RATE_LIMITED'
    | 'PLATFORM_BLOCKED'
    | 'TIMEOUT'
    | 'NOT_FOUND'
    | 'UPSTREAM_BROKEN'
    | 'INTERNAL_ERROR';

export type ResearchGatewayOperation =
    | 'search'
    | 'read'
    | 'capabilities'
    | 'health'
    | 'evidence';

export interface ResearchGatewayError {
    code: ResearchGatewayErrorCode;
    message: string;
    retryable?: boolean;
    provider?: string;
}

export interface ResearchGatewayProviderStatus {
    id: string;
    status: 'success' | 'empty' | 'degraded' | 'unavailable' | 'disabled';
    resultCount?: number;
    errorCode?: ResearchGatewayErrorCode;
    retryAfterMs?: number;
}

export interface ResearchGatewayMeta {
    total: number;
    durationMs: number;
    cached: boolean;
}

export interface ResearchGatewayEnvelope<TItem> {
    schemaVersion: '1.0';
    requestId: string;
    ok: boolean;
    operation: ResearchGatewayOperation;
    items: TItem[];
    providers?: ResearchGatewayProviderStatus[];
    meta?: ResearchGatewayMeta;
    error: ResearchGatewayError | null;
}

export interface ResearchGatewaySearchRequest {
    query: string;
    providers?: string[];
    limit?: number;
    language?: string;
    category?: SourceCategory;
    saveEvidence?: boolean;
}

export interface ResearchGatewayReadRequest {
    url: string;
    maxCharacters?: number;
    saveEvidence?: boolean;
}

export interface ResearchGatewaySource extends ResearchSource {
    provider: string;
    fetchedAt: string;
    evidenceId?: string | null;
}

export interface ResearchGatewayReadResult {
    url: string;
    title: string;
    text: string;
    provider: string;
    fetchedAt: string;
    evidenceId?: string | null;
}

export interface ResearchGatewayProviderCapability {
    id: string;
    displayName: string;
    operations: Array<'search' | 'read'>;
    status: 'available' | 'needs_setup' | 'disabled' | 'degraded';
    publicSource: boolean;
}

export interface ResearchGatewayHealth {
    status: 'healthy' | 'degraded' | 'unavailable';
    checkedAt: string;
    providers: ResearchGatewayProviderStatus[];
}

export interface ResearchGatewayEvidence {
    id: string;
    userId?: string;
    requestId: string;
    url: string;
    title: string;
    excerpt: string;
    provider: string;
    capturedAt: string;
    expiresAt: string;
}

export interface ResearchGatewayPort {
    search(
        request: ResearchGatewaySearchRequest,
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<ResearchGatewaySource>>;
    read(
        request: ResearchGatewayReadRequest,
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<ResearchGatewayReadResult>>;
    getCapabilities(
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<ResearchGatewayProviderCapability>>;
    getHealth(
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<ResearchGatewayHealth>>;
    getEvidence(
        evidenceId: string,
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<ResearchGatewayEvidence>>;
}

/** Converts gateway results into the existing Research Engine source model. */
export function toResearchSource(source: ResearchGatewaySource): ResearchSource {
    return {
        id: source.id,
        title: source.title,
        url: source.url,
        snippet: source.snippet,
        category: source.category,
        sourceType: source.sourceType,
        relevanceScore: source.relevanceScore,
        timestamp: source.timestamp,
        ...(source.authors ? { authors: source.authors } : {}),
        ...(source.year !== undefined ? { year: source.year } : {}),
        ...(source.doi ? { doi: source.doi } : {}),
        ...(source.citationCount !== undefined ? { citationCount: source.citationCount } : {}),
    };
}
