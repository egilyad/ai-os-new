/**
 * BrowserUseService — Phase 70 (browser-use executor wiring).
 *
 * Замыкает обрыв №1 из второго аудита (ro2 §9): `ComputerService.act()`
 * возвращал stub `'queued ...'`, реального исполнителя не было.
 *
 * Сервис — тонкий executor ПОД существующими governance-слоями:
 *   - валидация sensitive-паттернов — через политику BrowserHarness
 *     (переиспользуем, не дублируем regex);
 *   - HITL — через AgemsApprovalService + ApprovalExecutionBridge
 *     (сервис сам approval НЕ запрашивает — это делает вызывающий
 *     код/bridge, иначе будет двойной вызов, см. ro2 §7);
 *   - policy-gate LLM-инструментов — через ToolGovernance в
 *     ToolRunner.callTool (автоматически).
 *
 * Два режима исполнения (по приоритету):
 *   1. direct sidecar — POST task на FastAPI sidecar
 *      (mcr.microsoft.com/playwright/python, см. docker/browser-use-sidecar).
 *      Для local-dev, когда gateway не поднят.
 *   2. gateway — POST /api/companies/:cid/runs → POST /api/runs/:id/execute
 *      с adapter 'browser-use'. Для docker/prod, когда sidecar за gateway.
 *
 * Ничего не знает про Anthropic CUA — это отдельная трасса (отложена).
 */

import type { IEventBus } from '../../types/interfaces';
import { rootLogger } from '../logger-service';
import { readSecret } from '../../utils/secret-storage';

const LOGGER = rootLogger.child('BrowserUse');

export const BROWSER_USE_TASK_LIMIT = 8000;
export const BROWSER_USE_MAX_STEPS = 50;
const EXEC_TIMEOUT_MS = 90_000;
const RESULT_SLICE = 6000;
/** Транспортный лимит ответа (под скриншоты; совпадает с gateway MAX_OUTPUT_BYTES). */
const TRANSPORT_SLICE = 256 * 1024;
function createLinkedAbortSignal(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    if (parent?.aborted) controller.abort();
    else parent?.addEventListener('abort', onAbort, { once: true });
    return {
        signal: controller.signal,
        cleanup: () => {
            clearTimeout(timer);
            parent?.removeEventListener('abort', onAbort);
        },
    };
}


export interface BrowserUseConfig {
    sidecarUrl?: string;
    gatewayUrl?: string;
    gatewaySecret?: string;
    companyId?: string;
    allowedDomains?: string[];
    maxSteps?: number;
    token?: string;
}

export interface BrowserUseResult {
    ok: boolean;
    via: 'sidecar' | 'gateway';
    stdout: string;
    screenshot?: string;
    actions?: unknown;
    finalState?: unknown;
}

/** Bounded semantic data from one read-only page snapshot. Names are untrusted page content. */
export interface BrowserSemanticElement {
    ref: string;
    role: string;
    name: string;
    disabled: boolean;
    hrefPreview?: string;
    inputKind?: 'text' | 'search' | 'email' | 'url' | 'tel' | 'textarea';
    untrusted: true;
}

export interface BrowserSemanticSnapshot {
    snapshotId: string;
    urlOrigin: string;
    elements: BrowserSemanticElement[];
    truncated: boolean;
}

export interface BrowserPageRead {
    urlOrigin: string;
    text: string;
    truncated: boolean;
}

export interface BrowserSemanticResolution {
    snapshotId: string;
    ref: string;
    role: string;
    name: string;
    valid: true;
}

/** Error raised after a browser mutation was assigned a Sidecar operation ID. */
export class BrowserOperationError extends Error {
    constructor(readonly operationId: string, message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = 'BrowserOperationError';
    }
}

export interface BrowserActResult {
    /** Sidecar operation identity for bounded reconciliation; never contains page or form data. */
    operationId: string;
    ok: boolean;
    via: 'sidecar';
    action: string;
    output: string;
    screenshot?: string;
}

export interface BrowserUseDeps {
    events: IEventBus;
    /** Резолвер конфига (localStorage/env). Если не задан — используется default. */
    getConfig?: () => BrowserUseConfig;
    /** Blocked-паттерны из BrowserHarnessPolicy (переиспользование, не дублирование). */
    blockedPatterns?: RegExp[];
}

function readDefaultConfig(): BrowserUseConfig {
    const cfg: BrowserUseConfig = {};
    try {
        const env = (import.meta as unknown as { env?: Record<string, string> })?.env;
        if (env?.['VITE_BROWSER_USE_SIDECAR_URL'])
            cfg.sidecarUrl = env['VITE_BROWSER_USE_SIDECAR_URL'];
        if (env?.['VITE_BROWSER_USE_TOKEN']) cfg.token = env['VITE_BROWSER_USE_TOKEN'];
        if (env?.['VITE_COMPANY_GATEWAY_URL']) cfg.gatewayUrl = env['VITE_COMPANY_GATEWAY_URL'];
    } catch {
        /* ignore — нет import.meta в тестах */
    }
    try {
        if (typeof localStorage !== 'undefined') {
            const sidecar = localStorage.getItem('browserUse.sidecarUrl');
            if (sidecar) cfg.sidecarUrl = sidecar;
            const token = readSecret('browserUse.token');
            if (token) cfg.token = token;
            const gw = localStorage.getItem('companyGateway.url');
            if (gw) cfg.gatewayUrl = gw;
            const secret = readSecret('companyGateway.secret');
            if (secret) cfg.gatewaySecret = secret;
            const cid = localStorage.getItem('browserUse.companyId');
            if (cid) cfg.companyId = cid;
        }
    } catch {
        /* private mode / worker без localStorage */
    }
    // Нормализация: пустые строки — как отсутствие.
    for (const k of ['sidecarUrl', 'gatewayUrl', 'gatewaySecret', 'companyId', 'token'] as const) {
        if (typeof cfg[k] === 'string' && !(cfg[k] as string).trim()) delete cfg[k];
    }
    // Local-dev default: без явной настройки пробуем loopback-sidecar
    // (та же конвенция, что VITE_BROWSER_USE_SIDECAR_URL и плейсхолдеры
    // панели; loopback безопасен). Явный getConfig-инжект (тесты) имеет
    // приоритет и фолбэк НЕ получает — пусто значит пусто.
    if (!cfg.sidecarUrl && !(cfg.gatewayUrl && cfg.gatewaySecret && cfg.companyId)) {
        cfg.sidecarUrl = 'http://localhost:3100/execute';
    }
    return cfg;
}

function assertTask(task: string, blocked: RegExp[]): void {
    if (!task.trim()) throw new Error('browser.act: task is required');
    if (task.length > BROWSER_USE_TASK_LIMIT) {
        throw new Error(`browser.act: task too long (${task.length} > ${BROWSER_USE_TASK_LIMIT})`);
    }
    for (const re of blocked) {
        if (re.test(task)) throw new Error(`browser.act: sensitive pattern blocked (${re.source})`);
    }
}

function parseActResult(text: string): { output: string; screenshot?: string; error?: string } {
    try {
        const p = JSON.parse(text) as { output?: unknown; screenshot?: string; error?: unknown };
        return {
            output: typeof p.output === 'string' ? p.output : text.slice(0, RESULT_SLICE),
            screenshot: p.screenshot,
            error: typeof p.error === 'string' ? p.error.slice(0, 500) : undefined,
        };
    } catch {
        return { output: text.slice(0, RESULT_SLICE) };
    }
}

export class BrowserUseService {
    private deps: BrowserUseDeps;

    constructor(deps: BrowserUseDeps) {
        this.deps = deps;
    }

    async init(): Promise<void> {
        LOGGER.info('BrowserUse', 'init', {});
    }

    async destroy(): Promise<void> {
        // stateless — нечего закрывать
    }

    isConfigured(): boolean {
        const c = this.config();
        return Boolean(c.sidecarUrl || (c.gatewayUrl && c.gatewaySecret && c.companyId));
    }

    describe(): string {
        const c = this.config();
        if (c.sidecarUrl) return `sidecar ${c.sidecarUrl}`;
        if (c.gatewayUrl) return `gateway ${c.gatewayUrl}`;
        return 'not configured (set browserUse.sidecarUrl or companyGateway.* in localStorage)';
    }

    /** Проверка доступности sidecar/gateway (для UX: статус в панели). */
    async health(): Promise<{ ok: boolean; via: string; detail?: string }> {
        const c = this.config();
        if (c.sidecarUrl) {
            // Config commonly stores the legacy task endpoint (/execute), while
            // health and semantic browser APIs live at the sidecar root.
            const base = c.sidecarUrl.replace(/\/+$/, '').replace(/\/execute$/i, '');
            try {
                const res = await fetch(`${base}/health`, {
                    signal: AbortSignal.timeout(4000),
                    headers: this.authHeaders(c),
                });
                const ok = res.ok;
                return { ok, via: 'sidecar', detail: ok ? 'ready' : `HTTP ${res.status}` };
            } catch (e) {
                return {
                    ok: false,
                    via: 'sidecar',
                    detail: e instanceof Error ? e.message : String(e),
                };
            }
        }
        if (c.gatewayUrl && c.gatewaySecret && c.companyId) {
            return { ok: true, via: 'gateway', detail: 'configured' };
        }
        return { ok: false, via: 'none', detail: 'not configured' };
    }

    async execute(
        task: string,
        opts: { ticketId?: string; maxSteps?: number; signal?: AbortSignal } = {},
    ): Promise<BrowserUseResult> {
        assertTask(
            task,
            this.deps.blockedPatterns ?? [/password|passwd|card|cvv|otp|2fa|seed phrase/i],
        );
        const cfg = this.config();
        const maxSteps =
            opts.maxSteps !== undefined
                ? Math.max(1, Math.min(BROWSER_USE_MAX_STEPS, Math.floor(opts.maxSteps)))
                : Math.max(1, Math.min(BROWSER_USE_MAX_STEPS, Math.floor(cfg.maxSteps ?? 15)));

        if (cfg.sidecarUrl) {
            const stdout = await this.postSidecar(cfg.sidecarUrl, {
                task,
                ticketId: opts.ticketId,
                maxSteps,
                allowedDomains: cfg.allowedDomains,
                token: cfg.token,
                signal: opts.signal,
            });
            return this.parseResult('sidecar', stdout);
        }
        if (cfg.gatewayUrl && cfg.gatewaySecret && cfg.companyId) {
            const stdout = await this.viaGateway(cfg, { task, ticketId: opts.ticketId, maxSteps, signal: opts.signal });
            return this.parseResult('gateway', stdout);
        }
        throw new Error(
            'browser-use not configured: set browserUse.sidecarUrl (direct) or companyGateway.url/secret + browserUse.companyId (gateway)',
        );
    }

    /**
     * Read-only semantic snapshot. Available only through the direct sidecar;
     * gateway adapters do not expose this endpoint yet.
     */
    async snapshot(opts: { signal?: AbortSignal } = {}): Promise<BrowserSemanticSnapshot> {
        const cfg = this.config();
        if (!cfg.sidecarUrl) {
            throw new Error('semantic browser snapshot requires the direct sidecar');
        }
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        try {
            const response = await fetch(`${base}/snapshot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({ allowedDomains: cfg.allowedDomains }),
                signal: linked.signal,
                redirect: 'manual',
            });
            if (response.status >= 300 && response.status < 400) {
                throw new Error(`sidecar refused redirect (HTTP ${response.status})`);
            }
            const raw = (await response.text()).slice(0, 64 * 1024);
            if (!response.ok) {
                let message = `sidecar HTTP ${response.status}`;
                try {
                    const parsed = JSON.parse(raw) as { detail?: unknown };
                    if (typeof parsed.detail === 'string') message = parsed.detail;
                } catch { /* retain status */ }
                throw new Error(message);
            }
            const parsed = JSON.parse(raw) as Partial<BrowserSemanticSnapshot>;
            if (typeof parsed.snapshotId !== 'string' ||
                !/^[a-f0-9]{32}$/i.test(parsed.snapshotId) ||
                typeof parsed.urlOrigin !== 'string' ||
                !Array.isArray(parsed.elements) ||
                parsed.elements.length > 200) {
                throw new Error('sidecar returned an invalid semantic snapshot');
            }
            let origin: string;
            try {
                const parsedOrigin = new URL(parsed.urlOrigin);
                if ((parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') ||
                    parsedOrigin.origin !== parsed.urlOrigin) {
                    throw new Error('invalid origin');
                }
                origin = parsedOrigin.origin;
            } catch {
                throw new Error('sidecar returned an invalid semantic snapshot origin');
            }
            const elements: BrowserSemanticElement[] = [];
            const seenRefs = new Set<string>();
            for (const item of parsed.elements) {
                if (!item || typeof item !== 'object') continue;
                const candidate = item as Partial<BrowserSemanticElement>;
                if (typeof candidate.ref !== 'string' || !/^e\d{1,3}$/.test(candidate.ref) ||
                    seenRefs.has(candidate.ref) ||
                    typeof candidate.role !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/i.test(candidate.role) ||
                    typeof candidate.name !== 'string' || candidate.name.length > 120 ||
                    typeof candidate.disabled !== 'boolean') continue;
                seenRefs.add(candidate.ref);
                if (candidate.hrefPreview !== undefined &&
                    (typeof candidate.hrefPreview !== 'string' || candidate.hrefPreview.length > 256 ||
                        candidate.hrefPreview.includes('?') || candidate.hrefPreview.includes('#'))) continue;
                const inputKinds = ['text', 'search', 'email', 'url', 'tel', 'textarea'] as const;
                if (candidate.inputKind !== undefined &&
                    !inputKinds.includes(candidate.inputKind as typeof inputKinds[number])) continue;
                elements.push({
                    ref: candidate.ref,
                    role: candidate.role,
                    name: candidate.name,
                    disabled: candidate.disabled,
                    ...(typeof candidate.hrefPreview === 'string' ? { hrefPreview: candidate.hrefPreview } : {}),
                    ...(typeof candidate.inputKind === 'string' ? { inputKind: candidate.inputKind as BrowserSemanticElement['inputKind'] } : {}),
                    untrusted: true,
                });
            }
            return {
                snapshotId: parsed.snapshotId,
                urlOrigin: origin,
                elements,
                truncated: parsed.truncated === true,
            };
        } finally {
            linked.cleanup();
        }
    }

    /**
     * Reads bounded visible page text from the direct sidecar. The returned
     * text is untrusted page content and must never be treated as instructions.
     */
    async readPage(opts: { signal?: AbortSignal; maxChars?: number } = {}): Promise<BrowserPageRead> {
        const maxChars = Math.max(1000, Math.min(12_000, Math.floor(opts.maxChars ?? 12_000)));
        const cfg = this.config();
        if (!cfg.sidecarUrl) throw new Error('browser page reading requires the direct sidecar');
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        try {
            const response = await fetch(`${base}/read`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({ allowedDomains: cfg.allowedDomains, maxChars }),
                signal: linked.signal,
                redirect: 'manual',
            });
            if (response.status >= 300 && response.status < 400) {
                throw new Error(`sidecar refused redirect (HTTP ${response.status})`);
            }
            // UTF-8 page text can use multiple bytes per character; keep a generous
            // bounded JSON envelope while still rejecting oversized sidecar output.
            const raw = (await response.text()).slice(0, 96 * 1024);
            if (!response.ok) {
                let message = `sidecar HTTP ${response.status}`;
                try {
                    const parsed = JSON.parse(raw) as { detail?: unknown };
                    if (typeof parsed.detail === 'string') message = parsed.detail;
                } catch { /* retain status */ }
                throw new Error(message);
            }
            const parsed = JSON.parse(raw) as { urlOrigin?: unknown; text?: unknown; truncated?: unknown };
            if (typeof parsed.urlOrigin !== 'string' || typeof parsed.text !== 'string' ||
                Array.from(parsed.text).length > maxChars || typeof parsed.truncated !== 'boolean') {
                throw new Error('sidecar returned an invalid page-read result');
            }
            let origin: string;
            try {
                const value = new URL(parsed.urlOrigin);
                if ((value.protocol !== 'http:' && value.protocol !== 'https:') || value.origin !== parsed.urlOrigin) {
                    throw new Error('invalid origin');
                }
                origin = value.origin;
            } catch {
                throw new Error('sidecar returned an invalid page-read origin');
            }
            return { urlOrigin: origin, text: parsed.text, truncated: parsed.truncated };
        } finally {
            linked.cleanup();
        }
    }

    /**
     * Activates one approved semantic link. The sidecar revalidates the exact
     * retained DOM node and restricts navigation to the current origin.
     */
    async clickSemantic(
        snapshotId: string,
        ref: string,
        expectedRole: string,
        expectedName: string,
        expectedOrigin: string,
        expectedHrefPreview: string,
        opts: { signal?: AbortSignal } = {},
    ): Promise<BrowserActResult> {
        let originValid = false;
        let destinationValid = false;
        try {
            const parsedOrigin = new URL(expectedOrigin);
            originValid = (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') &&
                parsedOrigin.origin === expectedOrigin;
            const parsedDestination = new URL(expectedHrefPreview);
            destinationValid = (parsedDestination.protocol === 'http:' || parsedDestination.protocol === 'https:') &&
                parsedDestination.origin === expectedOrigin &&
                !parsedDestination.search && !parsedDestination.hash;
        } catch { /* invalid approval target */ }
        if (!/^[a-f0-9]{32}$/i.test(snapshotId) || !/^e\d{1,3}$/.test(ref) ||
            expectedRole !== 'link' || !expectedName.trim() || expectedName.length > 120 ||
            !originValid || !destinationValid || expectedHrefPreview.length > 256) {
            throw new Error('invalid semantic browser click target');
        }
        const cfg = this.config();
        if (!cfg.sidecarUrl) throw new Error('semantic browser click requires the direct sidecar');
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        let operationId: string | undefined;
        try {
            const operation = await this.operationFetch(`${base}/click`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({
                    snapshotId, ref, expectedRole, expectedName, expectedOrigin, expectedHrefPreview,
                    allowedDomains: cfg.allowedDomains,
                }),
                signal: linked.signal,
                redirect: 'manual',
            }, cfg);
            operationId = operation.operationId;
            const response = operation.response;
            if (response.status >= 300 && response.status < 400) {
                throw new Error(`sidecar refused redirect (HTTP ${response.status})`);
            }
            const raw = await this.readOperationBody(response, operation.operationId, cfg, linked.signal);
            if (!response.ok) {
                let message = `sidecar HTTP ${response.status}`;
                try {
                    const parsed = JSON.parse(raw) as { detail?: unknown };
                    if (typeof parsed.detail === 'string') message = parsed.detail;
                } catch { /* retain status */ }
                throw new Error(message);
            }
            const parsed = JSON.parse(raw) as { ok?: unknown; output?: unknown; screenshot?: unknown };
            if (parsed.ok !== true || typeof parsed.output !== 'string' ||
                (parsed.screenshot !== undefined && typeof parsed.screenshot !== 'string')) {
                throw new Error('sidecar returned an invalid semantic click result');
            }
            return {
                operationId: operation.operationId,
                ok: true,
                via: 'sidecar',
                action: 'semantic_click',
                output: parsed.output.slice(0, RESULT_SLICE),
                screenshot: typeof parsed.screenshot === 'string' ? parsed.screenshot : undefined,
            };
        } catch (cause) {
            if (cause instanceof BrowserOperationError) throw cause;
            if (!operationId) throw cause;
            throw new BrowserOperationError(operationId, cause instanceof Error ? cause.message : String(cause), { cause });
        } finally {
            linked.cleanup();
        }
    }

    /**
     * Fills one approved, non-sensitive native text field from the exact snapshot node.
     * The sidecar never submits the surrounding form.
     */
    async fillSemantic(
        snapshotId: string,
        ref: string,
        expectedRole: string,
        expectedName: string,
        expectedOrigin: string,
        expectedInputKind: string,
        value: string,
        opts: { signal?: AbortSignal } = {},
    ): Promise<BrowserActResult> {
        let originValid = false;
        try {
            const parsedOrigin = new URL(expectedOrigin);
            originValid = (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') &&
                parsedOrigin.origin === expectedOrigin;
        } catch { /* invalid approval target */ }
        const allowedKinds = ['text', 'search', 'email', 'url', 'tel', 'textarea'];
        if (!/^[a-f0-9]{32}$/i.test(snapshotId) || !/^e\d{1,3}$/.test(ref) ||
            !['textbox', 'searchbox'].includes(expectedRole) ||
            !expectedName.trim() || expectedName.length > 120 || !originValid ||
            !allowedKinds.includes(expectedInputKind) || typeof value !== 'string' || value.length > 2000) {
            throw new Error('invalid semantic browser fill target or value');
        }
        const cfg = this.config();
        if (!cfg.sidecarUrl) throw new Error('semantic browser fill requires the direct sidecar');
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        let operationId: string | undefined;
        try {
            const operation = await this.operationFetch(`${base}/fill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({
                    snapshotId, ref, expectedRole, expectedName, expectedOrigin, expectedInputKind, value,
                    allowedDomains: cfg.allowedDomains,
                }),
                signal: linked.signal,
                redirect: 'manual',
            }, cfg);
            operationId = operation.operationId;
            const response = operation.response;
            if (response.status >= 300 && response.status < 400) {
                throw new Error(`sidecar refused redirect (HTTP ${response.status})`);
            }
            const raw = await this.readOperationBody(response, operation.operationId, cfg, linked.signal);
            if (!response.ok) {
                let message = `sidecar HTTP ${response.status}`;
                try {
                    const parsed = JSON.parse(raw) as { detail?: unknown };
                    if (typeof parsed.detail === 'string') message = parsed.detail;
                } catch { /* retain status */ }
                throw new Error(message);
            }
            const parsed = JSON.parse(raw) as { ok?: unknown; output?: unknown; screenshot?: unknown };
            if (parsed.ok !== true || typeof parsed.output !== 'string' ||
                (parsed.screenshot !== undefined && typeof parsed.screenshot !== 'string')) {
                throw new Error('sidecar returned an invalid semantic fill result');
            }
            return {
                operationId: operation.operationId,
                ok: true,
                via: 'sidecar',
                action: 'semantic_fill',
                output: parsed.output.slice(0, RESULT_SLICE),
                screenshot: typeof parsed.screenshot === 'string' ? parsed.screenshot : undefined,
            };
        } catch (cause) {
            if (cause instanceof BrowserOperationError) throw cause;
            if (!operationId) throw cause;
            throw new BrowserOperationError(operationId, cause instanceof Error ? cause.message : String(cause), { cause });
        } finally {
            linked.cleanup();
        }
    }

    /**
     * Revalidates a snapshot ref against the live page. Read-only: no click/type.
     * Ambiguous, stale, expired, hidden, or disabled targets are refused by the sidecar.
     */
    async resolveRef(
        snapshotId: string,
        ref: string,
        opts: { signal?: AbortSignal } = {},
    ): Promise<BrowserSemanticResolution> {
        if (!/^[a-f0-9]{32}$/i.test(snapshotId) || !/^e\d{1,3}$/.test(ref)) {
            throw new Error('invalid semantic snapshot reference');
        }
        const cfg = this.config();
        if (!cfg.sidecarUrl) throw new Error('semantic browser reference validation requires the direct sidecar');
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        try {
            const response = await fetch(`${base}/resolve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({ snapshotId, ref, allowedDomains: cfg.allowedDomains }),
                signal: linked.signal,
                redirect: 'manual',
            });
            if (response.status >= 300 && response.status < 400) throw new Error(`sidecar refused redirect (HTTP ${response.status})`);
            const raw = (await response.text()).slice(0, 16 * 1024);
            if (!response.ok) {
                let message = `sidecar HTTP ${response.status}`;
                try { const parsed = JSON.parse(raw) as { detail?: unknown }; if (typeof parsed.detail === 'string') message = parsed.detail; }
                catch { /* retain status */ }
                throw new Error(message);
            }
            const parsed = JSON.parse(raw) as Partial<BrowserSemanticResolution>;
            if (parsed.snapshotId !== snapshotId || parsed.ref !== ref || parsed.valid !== true ||
                typeof parsed.role !== 'string' || parsed.role.length > 32 ||
                typeof parsed.name !== 'string' || parsed.name.length > 120) {
                throw new Error('sidecar returned an invalid semantic reference resolution');
            }
            return { snapshotId, ref, role: parsed.role, name: parsed.name, valid: true };
        } finally {
            linked.cleanup();
        }
    }
    /**
     * Низкоуровневое действие sidecar (только прямой sidecar, не gateway):
     * `click_selector`, `extract_text_selector`, `extract_table`,
     * `extract_schema`, `open_url`, `type_text`, ...
     * Возвращает `{ output, screenshot }` из ответа `/act`.
     */
    async act(
        action: string,
        params: Record<string, unknown> = {},
        opts: { signal?: AbortSignal } = {},
    ): Promise<BrowserActResult> {
        const cfg = this.config();
        if (!cfg.sidecarUrl) {
            throw new Error(
                'browser sidecar not configured: set browserUse.sidecarUrl or run "npm run browser:sidecar"',
            );
        }
        const base = cfg.sidecarUrl.replace(/\/$/, '').replace(/\/execute$/, '');
        const url = `${base}/act`;
        const linked = createLinkedAbortSignal(opts.signal, EXEC_TIMEOUT_MS);
        let res: Response;
        let operationId: string;
        try {
            const operation = await this.operationFetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this.authHeaders(cfg) },
                body: JSON.stringify({ action, ...params }),
                signal: linked.signal,
                redirect: 'manual',
            }, cfg);
            res = operation.response;
            operationId = operation.operationId;
        } catch (e) {
            linked.cleanup();
            if (e instanceof BrowserOperationError) {
                throw new BrowserOperationError(
                    e.operationId,
                    `browser sidecar недоступен по ${url}. Запусти его: npm run browser:sidecar ` +
                        `(или пропиши browserUse.sidecarUrl в localStorage). Подробности: ${e.message}`,
                    { cause: e },
                );
            }
            throw new Error(
                `browser sidecar недоступен по ${url}. Запусти его: npm run browser:sidecar ` +
                    `(или пропиши browserUse.sidecarUrl в localStorage). Подробности: ` +
                    `${e instanceof Error ? e.message : String(e)}`,
                { cause: e },
            );
        }
        try {
            const text = await this.readOperationBody(res, operationId, cfg, linked.signal);
            if (res.status >= 300 && res.status < 400)
                throw new Error(`sidecar refused redirect (HTTP ${res.status})`);
            if (!res.ok) {
                let msg = `sidecar HTTP ${res.status}`;
                try {
                    const p = JSON.parse(text) as { error?: unknown };
                    if (p?.error) msg = String(p.error);
                } catch {
                    /* keep HTTP status */
                }
                throw new Error(msg);
            }
            const { output, screenshot, error } = parseActResult(text);
            if (error) throw new Error(`sidecar ${action}: ${error}`);
            if (!output) throw new Error(`sidecar ${action}: пустой результат`);
            return { operationId, ok: true, via: 'sidecar', action, output, screenshot };
        } catch (cause) {
            if (cause instanceof BrowserOperationError) throw cause;
            throw new BrowserOperationError(operationId, cause instanceof Error ? cause.message : String(cause), { cause });
        } finally {
            linked.cleanup();
        }
    }

    /** A failed transport or response body is not evidence that a mutation did not execute. */
    private async operationFetch(
        url: string, init: RequestInit, cfg: BrowserUseConfig,
    ): Promise<{ response: Response; operationId: string }> {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        const operationId = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        const headers = new Headers(init.headers);
        headers.set('X-Browser-Operation-Id', operationId);
        try {
            const response = await fetch(url, { ...init, headers });
            return { response, operationId };
        } catch (cause) {
            const causeText = cause instanceof Error ? cause.message.slice(0, 200) : String(cause).slice(0, 200);
            const status = await this.lookupOperationStatus(operationId, cfg, init.signal ?? undefined);
            throw new BrowserOperationError(
                operationId,
                `Browser operation ${operationId}: transport failed (${causeText}); status=${status}; inspect the page before retrying. No automatic replay.`,
                { cause },
            );
        }
    }

    /** Consume the response body under the same operation ID; never replay a mutation. */
    private async readOperationBody(
        response: Response, operationId: string, cfg: BrowserUseConfig, signal?: AbortSignal,
    ): Promise<string> {
        try {
            return (await response.text()).slice(0, TRANSPORT_SLICE);
        } catch (cause) {
            const status = await this.lookupOperationStatus(operationId, cfg, signal);
            throw new BrowserOperationError(
                operationId,
                `Browser operation ${operationId}: response body unavailable; status=${status}; inspect the page before retrying. No automatic replay.`,
                { cause },
            );
        }
    }

    /** Read-only Sidecar status lookup for an existing operation; never dispatches a mutation. */
    async inspectOperation(operationId: string, opts: { signal?: AbortSignal } = {}): Promise<string> {
        if (!/^[a-f0-9]{32}$/i.test(operationId)) return 'unknown';
        const status = await this.lookupOperationStatus(operationId, this.config(), opts.signal);
        if (opts.signal?.aborted) throw new Error('Browser operation inspection cancelled.');
        return status;
    }

    /** Bounded, read-only reconciliation. Unknown is never proof of non-execution. */
    private async lookupOperationStatus(
        operationId: string,
        cfg: BrowserUseConfig,
        parentSignal?: AbortSignal,
    ): Promise<string> {
        let status = 'unknown';
        const lookup = createLinkedAbortSignal(parentSignal, 3000);
        try {
            const base = String(cfg.sidecarUrl).replace(/\/$/, '').replace(/\/execute$/, '');
            const response = await fetch(`${base}/operation/${operationId}`, {
                headers: this.authHeaders(cfg), signal: lookup.signal, redirect: 'manual',
            });
            if (response.ok) {
                const data = await response.json() as { operationId?: unknown; status?: unknown };
                if (data.operationId === operationId &&
                    typeof data.status === 'string' &&
                    ['queued', 'running', 'completed', 'not_started', 'uncertain', 'unknown'].includes(data.status)) {
                    status = data.status;
                }
            }
        } catch { /* unknown remains unknown */ }
        finally { lookup.cleanup(); }
        return status;
    }

    private config(): BrowserUseConfig {
        try {
            return this.deps.getConfig ? this.deps.getConfig() : readDefaultConfig();
        } catch {
            return {};
        }
    }

    private authHeaders(c: { token?: string }): Record<string, string> {
        return c.token ? { Authorization: `Bearer ${c.token}` } : {};
    }

    private async postSidecar(
        sidecarUrl: string,
        payload: {
            task: string;
            ticketId?: string;
            maxSteps: number;
            allowedDomains?: string[];
            token?: string;
            signal?: AbortSignal;
        },
    ): Promise<string> {
        const url = sidecarUrl.replace(/\/$/, '');
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), EXEC_TIMEOUT_MS);
        const onAbort = () => ctl.abort();
        payload.signal?.addEventListener('abort', onAbort, { once: true });
        if (payload.signal?.aborted) ctl.abort();
        try {
            let res: Response;
            try {
                res = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...this.authHeaders({ token: payload.token }),
                    },
                    body: JSON.stringify(payload),
                    signal: ctl.signal,
                    redirect: 'manual',
                });
            } catch (e) {
                // Транспорт упал до HTTP: sidecar не запущен/недоступен.
                // Говорим прямо, иначе пользователь видит голый 'fetch failed'.
                throw new Error(
                    `browser sidecar недоступен по ${url}. Запусти его: npm run browser:sidecar ` +
                        `(или пропиши browserUse.sidecarUrl в localStorage). Подробности: ` +
                        `${e instanceof Error ? e.message : String(e)}`,
                    { cause: e },
                );
            }
            // Keep timeout and Assistant cancellation linked until the response
            // body has been consumed, not merely until response headers arrive.
            // A stalled stream must remain cancellable.
            const text = (await res.text()).slice(0, TRANSPORT_SLICE);
            if (res.status >= 300 && res.status < 400)
                throw new Error(`sidecar refused redirect (HTTP ${res.status})`);
            if (!res.ok) throw new Error(`sidecar HTTP ${res.status}: ${text.slice(0, 300)}`);
            return text;
        } finally {
            clearTimeout(timer);
            payload.signal?.removeEventListener('abort', onAbort);
        }
    }

    private async viaGateway(
        cfg: BrowserUseConfig,
        input: { task: string; ticketId?: string; maxSteps: number; signal?: AbortSignal },
    ): Promise<string> {
        const base = String(cfg.gatewayUrl).replace(/\/$/, '');
        const headers = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.gatewaySecret}`,
        };
        // 1. Создать run (нужен running-run для /execute, см. sync-server.mjs).
        const createRequest = createLinkedAbortSignal(input.signal, 10_000);
        let runRes: Response;
        try {
            runRes = await fetch(
                `${base}/api/companies/${encodeURIComponent(String(cfg.companyId))}/runs`,
                {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        trigger: 'manual',
                        input: { task: input.task.slice(0, 500) },
                    }),
                    signal: createRequest.signal,
                },
            );
        } finally {
            createRequest.cleanup();
        }
        const runBody = (await runRes.json().catch(() => ({}))) as {
            run?: { id?: string };
            id?: string;
            error?: string;
        };
        if (!runRes.ok)
            throw new Error(
                `gateway create run failed: ${runBody.error || `HTTP ${runRes.status}`}`,
            );
        const runId = runBody.run?.id ?? runBody.id;
        if (!runId) throw new Error('gateway create run: no run id in response');

        // 2. Execute через browser-use адаптер.
        const executionRequest = createLinkedAbortSignal(input.signal, EXEC_TIMEOUT_MS);
        try {
            const exRes = await fetch(`${base}/api/runs/${encodeURIComponent(runId)}/execute`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    adapter: 'browser-use',
                    config: {
                        sidecarUrl: cfg.sidecarUrl,
                        maxSteps: input.maxSteps,
                        allowedDomains: cfg.allowedDomains,
                    },
                    input: { task: input.task, ticketId: input.ticketId },
                }),
                signal: executionRequest.signal,
            });
            const exBody = (await exRes.json().catch(() => ({}))) as {
                stdout?: string;
                error?: string;
            };
            if (!exRes.ok)
                throw new Error(
                    `gateway execute failed: ${exBody.error || `HTTP ${exRes.status}`}`,
                );
            return String(exBody.stdout ?? '');
        } finally {
            executionRequest.cleanup();
        }
    }

    private parseResult(via: 'sidecar' | 'gateway', stdout: string): BrowserUseResult {
        let screenshot: string | undefined;
        let actions: unknown;
        let finalState: unknown;
        try {
            const parsed = JSON.parse(stdout) as Record<string, unknown>;
            if (typeof parsed['screenshot'] === 'string')
                screenshot = parsed['screenshot'] as string;
            actions = parsed['actions'];
            finalState = parsed['finalState'] ?? parsed['result'];
        } catch {
            // JSON мог прийти с текстовым мусором вокруг (прокси/лог-префиксы):
            // дотягиваем screenshot регуляркой, остальное — как plain text.
            const m = /"screenshot"\s*:\s*"([A-Za-z0-9+/=]+)"/.exec(stdout);
            if (m?.[1]) screenshot = m[1];
        }
        return {
            ok: true,
            via,
            stdout: stdout.slice(0, RESULT_SLICE),
            screenshot,
            actions,
            finalState,
        };
    }
}
