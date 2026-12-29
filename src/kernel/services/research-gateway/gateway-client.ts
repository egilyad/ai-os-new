import { z } from 'zod';
import {
    ResearchSourceSchema,
} from '../../contracts/research-engine';
import type {
    ResearchGatewayEnvelope,
    ResearchGatewayError,
    ResearchGatewayErrorCode,
    ResearchGatewayEvidence,
    ResearchGatewayOperation,
    ResearchGatewayPort,
    ResearchGatewayReadRequest,
    ResearchGatewaySearchRequest,
    ResearchGatewaySource,
} from '../../contracts/research-gateway';

export interface ResearchGatewayClientConfig {
    /** HTTPS origin or path prefix of the authenticated Research Gateway. */
    baseUrl: string;
    /** Resolves a short-lived, user-scoped gateway credential from SecureVault. */
    getAccessToken: () => Promise<string | null>;
    fetchImpl?: typeof fetch;
}

const ERROR_CODES: ResearchGatewayErrorCode[] = [
    'BAD_INPUT', 'UNAUTHORIZED', 'FORBIDDEN', 'NEED_SETUP', 'NEED_LOGIN',
    'RATE_LIMITED', 'PLATFORM_BLOCKED', 'TIMEOUT', 'NOT_FOUND',
    'UPSTREAM_BROKEN', 'INTERNAL_ERROR',
];

const errorSchema = z.object({
    code: z.enum(ERROR_CODES as [ResearchGatewayErrorCode, ...ResearchGatewayErrorCode[]]),
    message: z.string().max(1000),
    retryable: z.boolean().optional(),
    provider: z.string().optional(),
});

const providerStatusSchema = z.object({
    id: z.string(),
    status: z.enum(['success', 'empty', 'degraded', 'unavailable', 'disabled']),
    resultCount: z.number().int().nonnegative().optional(),
    errorCode: errorSchema.shape.code.optional(),
    retryAfterMs: z.number().nonnegative().optional(),
});

const envelopeSchema = z.object({
    schemaVersion: z.literal('1.0'),
    requestId: z.string().min(1),
    ok: z.boolean(),
    operation: z.enum(['search', 'read', 'capabilities', 'health', 'evidence']),
    items: z.array(z.unknown()),
    providers: z.array(providerStatusSchema).optional(),
    meta: z.object({
        total: z.number().int().nonnegative(),
        durationMs: z.number().nonnegative(),
        cached: z.boolean(),
    }).optional(),
    error: errorSchema.nullable(),
});

const gatewaySourceSchema = ResearchSourceSchema.extend({
    sourceType: z.enum([
        'duckduckgo', 'google_custom_search', 'wikipedia', 'arxiv', 'pubmed',
        'pubmed_central', 'semantic_scholar', 'openalex', 'crossref', 'dblp',
        'core', 'base', 'science_gov', 'hal', 'openaire', 'biorxiv', 'medrxiv',
        'chemrxiv', 'ieee_xplore', 'acm_dl', 'jstor', 'scopus', 'web_of_science',
        'ssrn', 'academia_edu', 'researchgate', 'philpapers', 'open_library',
        'wolfram_alpha', 'news_api', 'reddit', 'github', 'stack_overflow',
        'google_patents',
    ]),
    provider: z.string().min(1),
    fetchedAt: z.string().datetime(),
    evidenceId: z.string().nullable().optional(),
});

const readResultSchema = z.object({
    url: z.string().url(),
    title: z.string(),
    text: z.string(),
    provider: z.string(),
    fetchedAt: z.string().datetime(),
    evidenceId: z.string().nullable().optional(),
});

const capabilitySchema = z.object({
    id: z.string(),
    displayName: z.string(),
    operations: z.array(z.enum(['search', 'read'])),
    status: z.enum(['available', 'needs_setup', 'disabled', 'degraded']),
    publicSource: z.boolean(),
});

const healthSchema = z.object({
    status: z.enum(['healthy', 'degraded', 'unavailable']),
    checkedAt: z.string().datetime(),
    providers: z.array(providerStatusSchema),
});

const evidenceSchema = z.object({
    id: z.string(),
    userId: z.string().optional(),
    requestId: z.string(),
    url: z.string().url(),
    title: z.string(),
    excerpt: z.string().max(20000),
    provider: z.string(),
    capturedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
});

function normalizeBaseUrl(value: string): string {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
        throw new Error('Research Gateway URL must use HTTPS.');
    }
    if (url.username || url.password || url.search || url.hash) {
        throw new Error('Research Gateway URL must not contain credentials, query, or fragment.');
    }
    return url.toString().replace(/\/$/, '');
}

function fallbackError(code: ResearchGatewayErrorCode, message: string): ResearchGatewayError {
    return { code, message, retryable: code === 'TIMEOUT' || code === 'UPSTREAM_BROKEN' };
}

/**
 * Read-only HTTP client for the optional Cloudflare Research Gateway.
 * Authentication is supplied at call time; credentials are never persisted here.
 */
export class ResearchGatewayClient implements ResearchGatewayPort {
    private readonly baseUrl: string;
    private readonly fetchImpl: typeof fetch;

    constructor(private readonly config: ResearchGatewayClientConfig) {
        this.baseUrl = normalizeBaseUrl(config.baseUrl);
        this.fetchImpl = config.fetchImpl ?? fetch;
    }

    search(request: ResearchGatewaySearchRequest, signal?: AbortSignal) {
        return this.request('search', '/research/search', 'POST', request, gatewaySourceSchema, signal);
    }

    read(request: ResearchGatewayReadRequest, signal?: AbortSignal) {
        return this.request('read', '/research/read', 'POST', request, readResultSchema, signal);
    }

    getCapabilities(signal?: AbortSignal) {
        return this.request('capabilities', '/research/capabilities', 'GET', undefined, capabilitySchema, signal);
    }

    getHealth(signal?: AbortSignal) {
        return this.request('health', '/research/health', 'GET', undefined, healthSchema, signal);
    }

    getEvidence(evidenceId: string, signal?: AbortSignal) {
        if (!evidenceId.trim()) {
            return Promise.resolve(this.failure<ResearchGatewayEvidence>('evidence', fallbackError('BAD_INPUT', 'Evidence ID is required.')));
        }
        return this.request('evidence', `/research/evidence/${encodeURIComponent(evidenceId)}`, 'GET', undefined, evidenceSchema, signal);
    }

    private async request<T>(
        operation: ResearchGatewayOperation,
        path: string,
        method: 'GET' | 'POST',
        body: unknown,
        itemSchema: z.ZodType<T>,
        signal?: AbortSignal,
    ): Promise<ResearchGatewayEnvelope<T>> {
        if (signal?.aborted) {
            throw signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
        }

        let token: string | null;
        try {
            token = await this.config.getAccessToken();
        } catch {
            return this.failure(operation, fallbackError('NEED_SETUP', 'Gateway credential is unavailable.'));
        }
        if (!token) {
            return this.failure(operation, fallbackError('NEED_SETUP', 'Gateway credential is not configured.'));
        }

        try {
            const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
                method,
                headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${token}`,
                    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
                },
                ...(body === undefined ? {} : { body: JSON.stringify(body) }),
                signal,
            });

            let payload: unknown;
            try {
                payload = await response.json();
            } catch {
                return this.failure(operation, fallbackError('UPSTREAM_BROKEN', 'Gateway returned invalid JSON.'));
            }

            const parsed = envelopeSchema.safeParse(payload);
            if (!parsed.success || parsed.data.operation !== operation) {
                return this.failure(operation, fallbackError('UPSTREAM_BROKEN', 'Gateway response did not match the expected envelope.'));
            }

            const envelope = parsed.data;
            if (!response.ok || !envelope.ok) {
                const error = envelope.error ?? fallbackError(
                    response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 ? 'FORBIDDEN' : 'UPSTREAM_BROKEN',
                    `Gateway request failed with HTTP ${response.status}.`,
                );
                return { ...envelope, items: [], ok: false, error };
            }

            const items = envelope.items.map((item) => itemSchema.safeParse(item));
            if (items.some((item) => !item.success)) {
                return this.failure(operation, fallbackError('UPSTREAM_BROKEN', 'Gateway returned an invalid item.'));
            }
            return { ...envelope, items: items.map((item) => item.data as T) };
        } catch (error) {
            if (signal?.aborted) throw signal.reason ?? error;
            const message = error instanceof Error ? error.message : 'Gateway request failed.';
            const code: ResearchGatewayErrorCode = /timeout/i.test(message) ? 'TIMEOUT' : 'UPSTREAM_BROKEN';
            return this.failure(operation, fallbackError(code, message.slice(0, 500)));
        }
    }

    private failure<T>(
        operation: ResearchGatewayOperation,
        error: ResearchGatewayError,
    ): ResearchGatewayEnvelope<T> {
        return {
            schemaVersion: '1.0',
            requestId: `local-${Date.now().toString(36)}`,
            ok: false,
            operation,
            items: [],
            providers: [],
            meta: { total: 0, durationMs: 0, cached: false },
            error,
        };
    }
}
