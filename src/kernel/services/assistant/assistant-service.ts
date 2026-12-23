/**
 * AssistantService — the project assistant's brain.
 *
 * It is a harness, not a personality: the model is a replaceable engine, the
 * knowledge, the memory and the actions belong to the system. That is what
 * lets the assistant keep working when the user switches provider.
 *
 * The prompt is assembled from four layers of knowledge (see the design
 * note):
 *   A — documentary: wiki articles about the system;
 *   B — structural: panel → route → component → tests, derived from the code;
 *   C — episodic: what was learned earlier (long-term memory);
 *   D — operational: what is true right now (agents, tools, the session).
 *
 * Every action goes through the permission gate: reads are free, writes and
 * executions ask the human first.
 */
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IVetoGate } from '../../contracts/veto-gate';
import type { ChatMessage } from '../../types/llm-types';
import type {
    AssistantAction,
    AssistantActionResult,
    AssistantTurnRequest,
    AssistantTurnResult,
} from '../../contracts/assistant';
import type { IToolApprovalService } from '../../contracts/tool-approval';
import { digestApprovalInput } from '../agems-approval-service';
import type { AgemsApprovalService } from '../agems-approval-service';
import type { IDistributedLock, LockAcquisition } from '../../contracts/cross-tab-lock';
import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-names';
import {
    runToolLoop,
    type ToolLoopCallResult,
    type ToolLoopMessage,
    type ToolLoopTool,
} from '../tool-loop/tool-loop';
import { AssistantActionRegistry } from './assistant-action-registry';
import { ProjectKnowledgeService } from './project-knowledge-service';
import type { AgentPermissionService } from '../permissions/permission-service';
import type { CapabilityTrustService } from '../capability-trust/capability-trust-service';
import type { AssistantDiaryService } from './assistant-diary-service';
import type { AssistantExamService } from './assistant-exam-service';
import type { AssistantDiagnosisService } from './assistant-diagnosis-service';
import type { AssistantViewService } from './assistant-view-service';
import { ASSISTANT_IDENTITY } from './assistant-agent';
import { rootLogger } from '../logger-service';
import { redactPii } from '../../utils/pii-redact';

const MAX_LLM_ATTEMPTS = 2;
const RETRY_BACKOFF_MS = 1500;

function isTransientError(message: string): boolean {
    const m = message.toLowerCase();
    return (
        m.includes('network') ||
        m.includes('timeout') ||
        m.includes('fetch failed') ||
        m.includes('5') ||
        m.includes('econnreset') ||
        m.includes('socket')
    );
}

async function llmCallWithRetry(
    attempt: number,
    send: () => Promise<ToolLoopCallResult & { error?: string }>,
): Promise<ToolLoopCallResult & { error?: string }> {
    const res = await send();
    if (res.error && attempt < MAX_LLM_ATTEMPTS && isTransientError(res.error)) {
        await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS * attempt));
        return llmCallWithRetry(attempt + 1, send);
    }
    return res;
}

const LOGGER = rootLogger.child('Assistant');

const MAX_ROUNDS = 5;

/** Minimal local quarantine marker; deliberately excludes URLs, page text, and form values. */
const BROWSER_UNCERTAIN_STORAGE_KEY = 'assistant.browser.uncertain.v2';
const LEGACY_BROWSER_UNCERTAIN_STORAGE_KEY = 'assistant.browser.uncertain.v1';

interface BrowserUncertainMarker {
    version: 2;
    action: string;
    operationId?: string;
    recordedAt: number;
}

let inMemoryBrowserUncertainMarker: BrowserUncertainMarker | null = null;

function readBrowserUncertainMarker(): BrowserUncertainMarker | null {
    try {
        if (typeof localStorage === 'undefined') {
            return inMemoryBrowserUncertainMarker ?? { version: 2, action: 'assistant.browser.unknown', recordedAt: 0 };
        }
        // Any legacy marker remains authoritative quarantine, even if a v2 key also exists.
        if (localStorage.getItem(LEGACY_BROWSER_UNCERTAIN_STORAGE_KEY)) {
            return { version: 2, action: 'assistant.browser.unknown', recordedAt: 0 };
        }
        const raw = localStorage.getItem(BROWSER_UNCERTAIN_STORAGE_KEY);
        if (!raw) return inMemoryBrowserUncertainMarker;
        const parsed = JSON.parse(raw) as Partial<BrowserUncertainMarker>;
        if (parsed.version !== 2 || typeof parsed.action !== 'string' ||
            !/^assistant\.browser\.(navigate|click|fill)$/.test(parsed.action) ||
            (parsed.operationId !== undefined &&
                (typeof parsed.operationId !== 'string' || !/^[a-f0-9]{32}$/i.test(parsed.operationId))) ||
            typeof parsed.recordedAt !== 'number' || !Number.isSafeInteger(parsed.recordedAt) || parsed.recordedAt < 0) {
            // Legacy v1, corrupt, or unknown state remains quarantined; never silently discard it.
            return { version: 2, action: 'assistant.browser.unknown', recordedAt: 0 };
        }
        return parsed as BrowserUncertainMarker;
    } catch {
        // Storage access/parse failures must not turn a prior uncertain operation into permission.
        return inMemoryBrowserUncertainMarker ?? { version: 2, action: 'assistant.browser.unknown', recordedAt: 0 };
    }
}

/** Safe metadata view for the read-only browser recovery inspection action. */
export interface BrowserUncertainInspection {
    action: string;
    operationId?: string;
    recordedAt: number;
    markerVersion: 2;
    markerRevision: string;
}

function browserMarkerRevision(marker: BrowserUncertainMarker): string {
    return [marker.version, marker.action, marker.operationId ?? 'missing', marker.recordedAt].join(':');
}

export function inspectBrowserUncertainMarker(): BrowserUncertainInspection | null {
    const marker = readBrowserUncertainMarker() ?? (typeof localStorage === 'undefined'
        ? { version: 2 as const, action: 'assistant.browser.unknown', recordedAt: 0 }
        : null);
    if (!marker) return null;
    return {
        action: marker.action,
        ...(marker.operationId ? { operationId: marker.operationId } : {}),
        recordedAt: marker.recordedAt,
        markerVersion: 2,
        markerRevision: browserMarkerRevision(marker),
    };
}

/** Clear only the exact inspected v2 marker; legacy, corrupt, or ID-less markers cannot be released. */
export function clearBrowserUncertainMarker(expectedRevision: string): boolean {
    try {
        const marker = readBrowserUncertainMarker();
        if (!marker?.operationId || browserMarkerRevision(marker) !== expectedRevision) return false;
        if (typeof localStorage === 'undefined') {
            // A failed durable write leaves an exact in-memory quarantine marker.
            // It may be cleared only by the same revision-bound recovery flow.
            if (!inMemoryBrowserUncertainMarker ||
                browserMarkerRevision(inMemoryBrowserUncertainMarker) !== expectedRevision) return false;
            inMemoryBrowserUncertainMarker = null;
            return true;
        }
        if (localStorage.getItem(LEGACY_BROWSER_UNCERTAIN_STORAGE_KEY)) return false;
        const raw = localStorage.getItem(BROWSER_UNCERTAIN_STORAGE_KEY);
        if (!raw && inMemoryBrowserUncertainMarker &&
            browserMarkerRevision(inMemoryBrowserUncertainMarker) === expectedRevision) {
            inMemoryBrowserUncertainMarker = null;
            return true;
        }
        localStorage.removeItem(BROWSER_UNCERTAIN_STORAGE_KEY);
        if (localStorage.getItem(BROWSER_UNCERTAIN_STORAGE_KEY) !== null) return false;
        inMemoryBrowserUncertainMarker = null;
        return readBrowserUncertainMarker() === null;
    } catch {
        return false;
    }
}

/** Shared in-runtime queue for browser mutations across Assistant instances. */
let browserMutationLaneTail: Promise<void> = Promise.resolve();

/** Serializes mutations across AssistantService instances in this JS runtime. */
async function acquireBrowserMutationLane(): Promise<() => void> {
    const previous = browserMutationLaneTail;
    let release!: () => void;
    browserMutationLaneTail = new Promise<void>((resolve) => {
        release = resolve;
    });
    await previous;
    let released = false;
    return () => {
        if (released) return;
        released = true;
        release();
    };
}

/** Run a recovery-state transition under the same in-tab lane and cross-tab lease as browser mutations. */
export async function withBrowserMutationSerialization<T>(
    lockService: IDistributedLock | undefined,
    operation: (assertLease: () => Promise<void>) => Promise<T>,
): Promise<T> {
    if (!lockService) throw new Error('Browser recovery blocked: cross-tab serialization is unavailable.');
    if (!canPersistBrowserUncertainMarker()) {
        throw new Error('Browser recovery blocked: durable quarantine storage is unavailable.');
    }
    const releaseLocalLane = await acquireBrowserMutationLane();
    let lock: LockAcquisition | null = null;
    try {
        const acquired = await lockService.acquire('chat:assistant-browser-mutations', {
            ttl: 120_000,
            retryMs: 100,
            maxRetries: 20,
        });
        if (!acquired.lock) {
            throw new Error('Browser recovery blocked: another tab holds the browser mutation lock.');
        }
        lock = acquired.lock;
        const assertLease = async () => {
            if (!lock || !(await lockService.isFenceValid(lock))) {
                throw new Error('Browser recovery blocked: browser mutation lease is no longer valid.');
            }
        };
        await assertLease();
        return await operation(assertLease);
    } finally {
        if (lock) {
            try {
                await lockService.release(lock);
            } catch (error) {
                LOGGER.warn('Assistant', 'browser recovery lock release failed', {
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        }
        releaseLocalLane();
    }
}

/** Verify quarantine metadata can be persisted before allowing a browser mutation. */
export function canPersistBrowserUncertainMarker(): boolean {
    try {
        if (typeof localStorage === 'undefined') return false;
        const nonce = `${Date.now()}:${Math.random().toString(36).slice(2)}`;
        const key = `assistant.browser.uncertain.probe.${nonce}`;
        const previous = localStorage.getItem(key);
        const probe = `probe:${nonce}`;
        localStorage.setItem(key, probe);
        const writable = localStorage.getItem(key) === probe;
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
        return writable;
    } catch {
        return false;
    }
}

function persistBrowserUncertainMarker(action: string, operationId?: string): void {
    const marker: BrowserUncertainMarker = {
        version: 2, action,
        ...(typeof operationId === 'string' && /^[a-f0-9]{32}$/i.test(operationId) ? { operationId } : {}),
        recordedAt: Date.now(),
    };
    try {
        if (typeof localStorage === 'undefined') throw new Error('localStorage unavailable');
        localStorage.setItem(BROWSER_UNCERTAIN_STORAGE_KEY, JSON.stringify(marker));
    } catch (e) {
        inMemoryBrowserUncertainMarker = marker;
        LOGGER.warn('Assistant', 'could not persist browser mutation quarantine; in-memory guard remains active', {
            error: e instanceof Error ? e.message : String(e),
        });
    }
}


export interface AssistantServiceDeps {
    llm: ILLMClientService;
    actions: AssistantActionRegistry;
    knowledge: ProjectKnowledgeService;
    events: IEventBus;
    vetoGate?: IVetoGate;
    /** Agent id the assistant acts as — its permission state decides the gate. */
    agentId: string;
    /** Human-readable name of that agent node. */
    agentLabel?: string;
    /** Live lifecycle of that node, so the assistant does not lie about itself. */
    lifecycle?: { status(agentId: string): string };
    permissionService?: AgentPermissionService;
    approvalService?: IToolApprovalService;
    /** Durable one-use authority for browser mutations; required for browser writes. */
    browserApprovalAuthority?: Pick<AgemsApprovalService, 'requestApproval' | 'resolve' | 'claimBound'>;
    /** Cross-tab lease protecting browser mutations from concurrent Assistant turns. */
    browserMutationLock?: IDistributedLock;
    /** The trust ledger — what is verified vs only documented. */
    trust?: CapabilityTrustService;
    /** The assistant's own experience log. */
    diary?: AssistantDiaryService;
    /** The self-check gate. */
    exam?: AssistantExamService;
    /** Routing a symptom to the layer that owns it. */
    diagnosis?: AssistantDiagnosisService;
    /** Where the operator is right now. */
    view?: AssistantViewService;
    /** Long-term memory (episodic layer). */
    memory?: {
        recall(
            context: string,
            limit?: number,
        ): Promise<Array<{ content: string; metadata: { type?: string } }>>;
    };
    /** Append-only hash-chained audit log (M0.2). */
    audit?: {
        append(actor: string, action: string, target?: string, detail?: string): Promise<unknown>;
    };
    /** Load recent dialog history for a session (M1.1). */
    sessionHistory?: (sessionId: string) => Promise<Array<{ role: string; text: string }>>;
    /** The LLM-compiled wiki (Wiki Brain), queried as an extra knowledge layer. */
    wiki?: {
        search(query: string): Promise<Array<{ slug: string; title: string; snippet: string }>>;
        /** Related pages from the knowledge graph around a page. */
        neighbors?(slug: string): Promise<Array<{ slug: string; title: string }>>;
        /** M1.5 — multi-hop traversal. */
        traverse?(
            slug: string,
            opts?: { depth?: number; maxNodes?: number },
        ): Promise<Array<{ slug: string; title: string }>>;
        /** F2 — always-loaded Core page markdown. */
        core?(): Promise<string | undefined>;
    };
    /** Provider/model of the assistant; the session may override it. */
    provider?: string;
    model?: string;
    /**
     * Last-resort route when neither the request nor the service names one:
     * the assistant is expected to work on whatever key the user has.
     * Accepts an optional key id to pin the turn to a specific key.
     */
    resolveRoute?: (opts?: {
        keyId?: string;
    }) => { provider?: string; model?: string; apiKey?: string } | undefined;
}

export class AssistantService {
    private browserOutcomeUncertain = false;

    constructor(private readonly deps: AssistantServiceDeps) {
        this.browserOutcomeUncertain = readBrowserUncertainMarker() !== null;
    }

    /** The system prompt of the assistant (identity + rules). */
    systemPrompt(): string {
        const rules: string[] = [];
        if (this.deps.exam) rules.push(this.deps.exam.rule());
        if (this.deps.diagnosis) rules.push(this.deps.diagnosis.rule());
        if (rules.length === 0) return ASSISTANT_IDENTITY;
        return `${ASSISTANT_IDENTITY}\n\n${rules.join('\n')}`;
    }

    /**
     * Assemble the context block for a question.
     *
     * Layer A/B come from the knowledge service, layer C from the long-term
     * memory, layer D from the live state of the system.
     */
    async buildContext(question: string, sessionId?: string): Promise<string> {
        const blocks: string[] = [];

        const knowledge = await this.deps.knowledge.context(question);
        if (knowledge.markdown) blocks.push(knowledge.markdown);

        if (this.deps.wiki) {
            try {
                // F2 — SoMem Core page always first (bounded).
                if (this.deps.wiki.core) {
                    const core = await this.deps.wiki.core();
                    if (core) blocks.push('[WIKI CORE]', core.slice(0, 3000));
                }
                const wikiHits = await this.deps.wiki.search(question);
                if (wikiHits.length > 0) {
                    blocks.push(
                        '[WIKI BRAIN]',
                        wikiHits
                            .map((h) => `- [[${h.slug}]] ${h.title}: ${h.snippet.slice(0, 200)}`)
                            .join('\n'),
                    );
                }
                if (this.deps.wiki.neighbors) {
                    try {
                        const top = wikiHits[0];
                        if (top) {
                            const related = await this.deps.wiki.neighbors(top.slug);
                            if (related.length > 0) {
                                blocks.push(
                                    '[WIKI GRAPH — related pages]',
                                    related
                                        .slice(0, 8)
                                        .map((n) => `- [[${n.slug}]] ${n.title}`)
                                        .join('\n'),
                                );
                            }
                        }
                    } catch (e) {
                        LOGGER.warn('Assistant', 'context: wiki graph neighbors failed', {
                            error: e instanceof Error ? e.message : String(e),
                        });
                    }
                }
                if (this.deps.wiki.traverse) {
                    try {
                        const top = wikiHits[0];
                        if (top) {
                            const trail = await this.deps.wiki.traverse(top.slug, {
                                depth: 2,
                                maxNodes: 10,
                            });
                            if (trail.length > 1) {
                                blocks.push(
                                    '[WIKI GRAPH — multi-hop trail]',
                                    trail
                                        .slice(0, 10)
                                        .map((n) => `- [[${n.slug}]] ${n.title}`)
                                        .join('\n'),
                                );
                            }
                        }
                    } catch (e) {
                        LOGGER.warn('Assistant', 'context: wiki traverse failed', {
                            error: e instanceof Error ? e.message : String(e),
                        });
                    }
                }
            } catch (e) {
                LOGGER.warn('Assistant', 'context: wiki search failed', {
                    error: e instanceof Error ? e.message : String(e),
                });
            }
        }

        if (this.deps.memory) {
            try {
                const hits = await this.deps.memory.recall(question, 5);
                if (hits.length > 0) {
                    blocks.push(
                        '[RECALLED MEMORY]',
                        hits
                            .map(
                                (h) =>
                                    `- (${h.metadata.type ?? 'memory'}) ${h.content.slice(0, 240)}`,
                            )
                            .join('\n'),
                    );
                }
            } catch (e) {
                LOGGER.warn('Assistant', 'context: memory recall failed', {
                    error: e instanceof Error ? e.message : String(e),
                });
            }
        }

        // M1.1 — session history injection (token-budgeted, last 6 turns).
        if (sessionId && this.deps.sessionHistory) {
            try {
                const history = await this.deps.sessionHistory(sessionId);
                const turns = history.slice(-6);
                if (turns.length > 0) {
                    blocks.push(
                        '[SESSION HISTORY — recent turns]',
                        turns.map((t) => `- ${t.role}: ${t.text.slice(0, 300)}`).join('\n'),
                    );
                }
            } catch (e) {
                LOGGER.warn('Assistant', 'context: session history failed', {
                    error: e instanceof Error ? e.message : String(e),
                });
            }
        }

        blocks.push(
            '[LIVE STATE]',
            `- assistant agent id: ${this.deps.agentId}`,
            `- session: ${sessionId ?? 'none'}`,
            `- actions available: ${this.deps.actions.list().length}`,
        );

        const self = this.describeSelf();
        blocks.push(
            '[SELF]',
            `- you are the agent node "${self.id}" (${self.name}) of this system, status ${self.status}`,
            `- permission mode: ${self.mode} (preset ${self.preset})${self.denials > 0 ? `, ${self.denials} consecutive denials` : ''}`,
            '- reads need no approval; writes and executions ask the operator first',
        );

        const view = this.deps.view?.summary();
        if (view) {
            blocks.push(`[CURRENT VIEW] ${view} — the operator is looking at this screen`);
        }

        if (this.deps.trust) {
            const stats = this.deps.trust.stats();
            blocks.push(
                '[TRUST LEDGER]',
                `- ${stats.total} capability/capabilities: ${stats.verified} verified, ${stats.discovered} discovered, ${stats.declared} declared${stats.stale ? `, ${stats.stale} stale` : ''}`,
                '- rely on verified and discovered; a "declared" capability is only documentation',
            );
        }

        if (this.deps.diary) {
            const summary = this.deps.diary.summary(5);
            if (summary) {
                blocks.push('[DIARY — your own recent experience]', summary);
            }
        }

        // M1.2 — token budget: cap the assembled context (~12k chars ≈ 3k
        // tokens). Lower-priority layers (knowledge/wiki/memory) come first, so
        // the live state/self tail is preserved when trimming.
        const CONTEXT_BUDGET_CHARS = 12_000;
        let used = 0;
        const budgeted: string[] = [];
        for (const b of blocks) {
            if (used + b.length > CONTEXT_BUDGET_CHARS) {
                budgeted.push('[CONTEXT TRUNCATED — budget reached]');
                break;
            }
            used += b.length;
            budgeted.push(b);
        }
        return budgeted.join('\n\n');
    }

    /**
     * The permission gate for one action.
     *
     * Reads pass, writes and executions ask the human through the approval
     * channel. A denial is returned as a result so the model can explain it
     * instead of crashing.
     */
    private async gate(
        action: AssistantAction,
        args: Record<string, unknown>,
        signal?: AbortSignal,
    ): Promise<AssistantActionResult | null> {
        if (signal?.aborted) return { ok: false, detail: 'Action cancelled before approval.' };
        // Pausing the agent in the admin must mean something: a paused
        // assistant still answers, but it does not act.
        const lifecycle = this.deps.lifecycle?.status(this.deps.agentId);
        if (lifecycle === 'paused') {
            return {
                ok: false,
                detail: 'The assistant is paused in the Agents panel; resume it before acting.',
            };
        }
        const permissions = this.deps.permissionService;
        const decision = permissions
            ? await permissions.evaluate(this.deps.agentId, action.action, action.id)
            : { effect: action.approvalRequired ? 'ask' as const : 'allow' as const, reason: 'approval required' };
        if (signal?.aborted) return { ok: false, detail: 'Action cancelled before approval.' };
        if (decision.effect === 'deny') {
            return { ok: false, detail: `Permission denied: ${decision.reason}` };
        }
        if (decision.effect === 'allow' && !action.approvalRequired) return null;
        const approval = this.deps.approvalService;
        if (!approval) {
            return { ok: false, detail: `Permission required: ${decision.reason}` };
        }
        const verdict = await approval.request({
            toolId: action.id,
            agentId: this.deps.agentId,
            action: action.action,
            resource: action.id,
            reason: action.approvalReason?.(args) ?? decision.reason,
            input: action.approvalInput?.(args) ?? args,
        });
        if (signal?.aborted) return { ok: false, detail: 'Action cancelled after approval; execution was not started.' };
        if (verdict !== 'allow') return { ok: false, detail: 'The user did not allow this action.' };

        // Browser writes need a second, durable proof after the existing human
        // approval UI has returned allow. The binding is created by kernel code,
        // never from model-supplied approval IDs or digests.
        if (/^assistant\.browser\.(navigate|click|fill)$/.test(action.id) && action.approvalBindingInput) {
            const authority = this.deps.browserApprovalAuthority;
            if (!authority) {
                return { ok: false, detail: 'Browser action blocked: durable approval authority is unavailable.' };
            }
            try {
                const bindingInput = await action.approvalBindingInput(args);
                const request = await authority.requestApproval({
                    agentId: this.deps.agentId,
                    toolName: action.id,
                    toolInput: bindingInput,
                    category: 'browser',
                    riskLevel: 'high',
                    description: `Human-approved Assistant browser mutation: ${action.id}`,
                    expiresAt: Date.now() + 120_000,
                });
                if (!Number.isSafeInteger(request.id) || (request.id as number) < 1) {
                    throw new Error('durable approval did not return a valid request ID');
                }
                await authority.resolve(request.id as number, 'APPROVED', undefined, 'ui:direct:assistant-approval');
                await authority.claimBound({
                    approvalRequestId: request.id as number,
                    expectedAgentId: this.deps.agentId,
                    expectedToolName: action.id,
                    expectedInputDigest: await digestApprovalInput(bindingInput),
                });
            } catch (error) {
                LOGGER.warn('Assistant', 'browser action blocked because durable approval could not be claimed', {
                    action: action.id,
                    error: error instanceof Error ? error.message : String(error),
                });
                return { ok: false, detail: 'Browser action blocked: durable approval could not be verified and consumed.' };
            }
        }
        return null;
    }

    /** Browser mutations require a durable audit intent before the sidecar is invoked. */
    private async appendBrowserMutationIntent(
        action: AssistantAction,
        args: Record<string, unknown>,
    ): Promise<AssistantActionResult | null> {
        if (!/^assistant\.browser\.(navigate|click|fill)$/.test(action.id)) return null;
        if (!this.deps.audit) {
            return { ok: false, detail: 'Browser action blocked: audit service is unavailable.' };
        }
        try {
            const projected = action.approvalInput?.(args);
            let safeInput: Record<string, unknown> = {};
            if (projected && typeof projected === 'object' && !Array.isArray(projected)) {
                safeInput = { ...(projected as Record<string, unknown>) };
            }
            // Never persist field contents, even in escaped approval previews.
            delete safeInput['value'];
            delete safeInput['valueJson'];
            await this.deps.audit.append(
                this.deps.agentId,
                'assistant:browser:approved-intent',
                action.id,
                JSON.stringify(safeInput).slice(0, 1200),
            );
            return null;
        } catch (error) {
            LOGGER.warn('Assistant', 'browser action blocked because audit intent could not be persisted', {
                action: action.id,
                error: error instanceof Error ? error.message : String(error),
            });
            return { ok: false, detail: 'Browser action blocked: audit intent could not be persisted.' };
        }
    }

    /**
     * Which provider/model a turn runs on.
     *
     * A pinned key wins, then the request, then the configured assistant route,
     * then whatever active key the system has — an assistant that needs a
     * hand-configured default provider is useless on a fresh install.
     */
    private resolveRoute(req: AssistantTurnRequest): {
        provider?: string;
        model?: string;
        apiKey?: string;
    } {
        const pick = (provider?: string) =>
            provider && provider !== 'auto' && provider !== 'race' ? provider : undefined;

        if (req.keyId) {
            const pinned = this.deps.resolveRoute?.({ keyId: req.keyId });
            if (pinned?.provider) {
                return {
                    provider: pick(pinned.provider),
                    model: req.model ?? this.deps.model ?? pinned.model,
                    apiKey: pinned.apiKey,
                };
            }
        }

        const provider = pick(req.provider) ?? pick(this.deps.provider);
        const model = req.model ?? this.deps.model;
        if (provider) return { provider, model };
        const fallback = this.deps.resolveRoute?.();
        return { provider: pick(fallback?.provider), model: model ?? fallback?.model };
    }

    /**
     * Who the assistant is in this system: its agent node and its explicit
     * permission profile. Used both in the prompt and by `system.self`.
     */
    describeSelf(): {
        id: string;
        name: string;
        status: string;
        mode: string;
        preset: string;
        denials: number;
    } {
        const permissions = this.deps.permissionService;
        const state =
            permissions && typeof permissions.getState === 'function'
                ? permissions.getState(this.deps.agentId)
                : null;
        return {
            id: this.deps.agentId,
            name: this.deps.agentLabel ?? 'Project Assistant',
            status: this.deps.lifecycle?.status(this.deps.agentId) ?? 'unknown',
            mode: state?.mode ?? 'unknown',
            preset: state?.preset ?? 'unknown',
            denials: state?.consecutiveDenials ?? 0,
        };
    }

    /**
     * Make the assistant an explicit member of the permission system.
     *
     * Without stored state the engine treats the agent as "never configured";
     * the assistant is configured by design: guarded — reads are free, writes
     * and executions ask the operator.
     */
    private permissionSeeded = false;

    private async ensurePermissionState(): Promise<void> {
        const permissions = this.deps.permissionService;
        if (!permissions) return;
        if (typeof permissions.hasState !== 'function' || typeof permissions.setMode !== 'function')
            return;
        if (this.permissionSeeded || permissions.hasState(this.deps.agentId)) {
            this.permissionSeeded = true;
            return;
        }
        try {
            await permissions.setMode(this.deps.agentId, 'guarded');
            this.permissionSeeded = true;
        } catch (e) {
            LOGGER.warn('Assistant', 'Failed to seed the guarded permission state', {
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }

    /** Run one turn of the assistant. */
    async ask(req: AssistantTurnRequest): Promise<AssistantTurnResult> {
        const requestId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const startedAt = Date.now();
        // Duplicate detection is turn-local; uncertain outcomes are quarantined across turns.
        const attemptedBrowserMutations = new Set<string>();
        this.browserOutcomeUncertain = readBrowserUncertainMarker() !== null;
        await this.ensurePermissionState();
        const context = await this.buildContext(req.text, req.sessionId);
        const messages: ToolLoopMessage[] = [
            { role: 'system', content: this.systemPrompt() },
            { role: 'user', content: `${context}\n\n[QUESTION]\n${req.text}` },
        ];

        const definitions = this.selectRelevantTools(this.deps.actions.definitions(), req.text);
        const tools: ToolLoopTool[] = definitions.map((d) => ({
            name: d.function.name,
            description: d.function.description,
            parameters: d.function.parameters,
        }));
        const used: string[] = [];
        const route = this.resolveRoute(req);

        const loop = await runToolLoop(
            messages,
            async (conversation, available) => {
                const res = await llmCallWithRetry(1, () =>
                    this.deps.llm.sendMessage(conversation as unknown as ChatMessage[], {
                        provider: route.provider,
                        model: route.model,
                        temperature: 0.2,
                        maxTokens: 1500,
                        apiKeyOverride: route.apiKey,
                        signal: req.signal,
                        tools: available.map((t) => ({
                            type: 'function',
                            function: {
                                name: t.name,
                                description: t.description,
                                parameters: t.parameters,
                            },
                        })),
                        onChunk: (chunk: string) => {
                            this.deps.events.emit(EVENTS.ASSISTANT_CHUNK, { requestId, chunk });
                        },
                    }),
                );
                if (res.error) throw new Error(`LLM error: ${res.error}`);
                return { content: res.content, toolCalls: res.toolCalls };
            },
            {
                tools,
                maxRounds: MAX_ROUNDS,
                signal: req.signal,
                runTool: async (name, args) => {
                    const action = this.deps.actions.get(name);
                    if (!action) return `Unknown action: ${name}`;
                    this.deps.events.emit(EVENTS.ASSISTANT_TOOL_CALL, {
                        requestId,
                        action: name,
                        group: action.group,
                        args,
                        status: 'started',
                    });
                    const browserMutation = /^assistant\.browser\.(navigate|click|fill)$/.test(name);
                    // Tool arguments are flat JSON objects. Sort keys so equivalent calls
                    // with different property order cannot bypass the duplicate guard.
                    const mutationKey = browserMutation
                        ? JSON.stringify([name, Object.entries(args).sort(([a], [b]) => a.localeCompare(b))])
                        : null;
                    const duplicate = mutationKey !== null && attemptedBrowserMutations.has(mutationKey);
                    if (mutationKey !== null && !duplicate) attemptedBrowserMutations.add(mutationKey);
                    const persistedQuarantine = browserMutation ? readBrowserUncertainMarker() : null;
                    const quarantineStorageWritable = browserMutation && canPersistBrowserUncertainMarker();
                    let blocked = req.signal?.aborted
                        ? { ok: false, detail: 'Action cancelled before approval.' }
                        : browserMutation && !quarantineStorageWritable
                        ? { ok: false, detail: 'Browser mutation blocked: durable quarantine storage is unavailable.' }
                        : browserMutation && !this.deps.browserMutationLock
                        ? { ok: false, detail: 'Browser mutation blocked: cross-tab serialization is unavailable.' }
                        : browserMutation && (this.browserOutcomeUncertain || persistedQuarantine)
                        ? { ok: false, detail: 'Browser mutation blocked: previous outcome is unknown. Inspect the page using read-only tools; do not retry automatically.' }
                        : duplicate
                        ? { ok: false, detail: 'Duplicate browser mutation blocked for this turn; inspect the current page before retrying.' }
                        : await this.gate(action, args, req.signal);
                    if (!blocked && req.signal?.aborted) {
                        blocked = { ok: false, detail: 'Action cancelled after approval; execution was not started.' };
                    }
                    let browserLock: LockAcquisition | null = null;
                    let releaseLocalBrowserLane: (() => void) | null = null;
                    try {
                        if (browserMutation && !blocked) {
                            releaseLocalBrowserLane = await acquireBrowserMutationLane();
                            const lockService = this.deps.browserMutationLock;
                            if (!lockService) {
                                blocked = { ok: false, detail: 'Browser mutation blocked: cross-tab serialization is unavailable.' };
                            } else {
                                try {
                                    const acquired = await lockService.acquire('chat:assistant-browser-mutations', {
                                        ttl: 120_000,
                                        retryMs: 100,
                                        maxRetries: 20,
                                    });
                                    if (!acquired.lock) {
                                        blocked = { ok: false, detail: 'Browser mutation blocked: another Assistant turn holds the browser mutation lock, or the lock store is unavailable.' };
                                    } else {
                                        browserLock = acquired.lock;
                                        const latestMarker = readBrowserUncertainMarker();
                                        const fenceValid = await lockService.isFenceValid(browserLock);
                                        if (this.browserOutcomeUncertain || latestMarker || !fenceValid) {
                                            this.browserOutcomeUncertain = this.browserOutcomeUncertain || !!latestMarker;
                                            blocked = {
                                                ok: false,
                                                detail: latestMarker || this.browserOutcomeUncertain
                                                    ? 'Browser mutation blocked: a previous outcome is unknown. Inspect the page using read-only tools; do not retry automatically.'
                                                    : 'Browser mutation blocked: the cross-tab lock lease is no longer valid.',
                                            };
                                        }
                                    }
                                } catch (error) {
                                    blocked = {
                                        ok: false,
                                        detail: 'Browser mutation blocked: cross-tab lock acquisition or validation failed closed. ' +
                                            (error instanceof Error ? error.message : String(error)),
                                    };
                                }
                            }
                        }
                        const cancelledBeforeAudit = req.signal?.aborted === true;
                        const auditBlocked = blocked || cancelledBeforeAudit
                            ? null
                            : await this.appendBrowserMutationIntent(action, args);
                        const cancelled = req.signal?.aborted === true
                            ? { ok: false, detail: 'Action cancelled before execution.' }
                            : null;
                        if (browserMutation && !blocked && !auditBlocked && !cancelled) {
                            try {
                                const latestMarker = readBrowserUncertainMarker();
                                const lockService = this.deps.browserMutationLock;
                                const fenceValid = !!lockService && !!browserLock &&
                                    await lockService.isFenceValid(browserLock);
                                if (latestMarker || !fenceValid) {
                                    this.browserOutcomeUncertain = this.browserOutcomeUncertain || !!latestMarker;
                                    blocked = {
                                        ok: false,
                                        detail: latestMarker || this.browserOutcomeUncertain
                                            ? 'Browser mutation blocked: a previous outcome is unknown. Inspect the page using read-only tools; do not retry automatically.'
                                            : 'Browser mutation blocked: the cross-tab lock lease expired before dispatch.',
                                    };
                                }
                            } catch (error) {
                                blocked = {
                                    ok: false,
                                    detail: 'Browser mutation blocked: final lock validation failed closed. ' +
                                        (error instanceof Error ? error.message : String(error)),
                                };
                            }
                        }
                        const dispatched = !blocked && !auditBlocked && !cancelled;
                        let result: AssistantActionResult;
                        try {
                            result = blocked ?? auditBlocked ?? cancelled ??
                                (await this.deps.actions.run(name, args, { signal: req.signal }));
                        } catch (e) {
                            if (browserMutation && dispatched) {
                                this.browserOutcomeUncertain = true;
                                persistBrowserUncertainMarker(name);
                            }
                            throw e;
                        }
                        if (browserMutation && dispatched && !result.ok) {
                            this.browserOutcomeUncertain = true;
                            persistBrowserUncertainMarker(name, result.operationId);
                            result.detail = 'Browser action outcome unknown. Inspect the current page using read-only tools; further mutations are blocked across Assistant turns. ' + result.detail;
                        }
                        used.push(name);
                        // M0.2 — hash-chained audit for write/exec actions.
                        if (result.ok && this.deps.audit && action.group !== 'research') {
                            try {
                                await this.deps.audit.append(
                                    this.deps.agentId,
                                    `assistant:${name}`,
                                    name,
                                    /^assistant\.browser\.(navigate|click|fill)$/.test(name)
                                        ? 'Browser action completed.'
                                        : JSON.stringify(args).slice(0, 500),
                                );
                            } catch (e) {
                                LOGGER.warn('Assistant', 'audit append failed', {
                                    error: e instanceof Error ? e.message : String(e),
                                });
                            }
                        }
                        this.deps.events.emit(EVENTS.ASSISTANT_TOOL_CALL, {
                            requestId,
                            action: name,
                            group: action.group,
                            args,
                            status: result.ok ? 'done' : 'error',
                            detail: result.detail,
                            browserPreview: result.browserPreview,
                            browserActivity: result.browserActivity,
                        });
                        return [
                            result.ok ? 'OK' : 'FAILED',
                            result.detail,
                            result.evidence ? `evidence: ${result.evidence}` : '',
                        ]
                            .filter(Boolean)
                            .join('\n');
                    } finally {
                        if (browserLock) {
                            try {
                                await this.deps.browserMutationLock?.release(browserLock);
                            } catch (error) {
                                LOGGER.warn('Assistant', 'browser mutation lock release failed', {
                                    error: error instanceof Error ? error.message : String(error),
                                });
                            }
                        }
                        releaseLocalBrowserLane?.();
                    }
                },
            },
        );

        const cancelled = req.signal?.aborted === true;
        const rawFinal =
            cancelled && !loop.content.trim() ? 'Остановлено пользователем.' : loop.content;
        const finalContent = redactPii(rawFinal);

        if (this.deps.vetoGate) {
            const vetoes = this.deps.vetoGate.check(finalContent, 'assistant');
            if (vetoes.length > 0) {
                const reason = `Ответ ассистента заблокирован исключением: ${vetoes[0]!.name}`;
                this.deps.events.emit(EVENTS.VETO_TRIGGERED, {
                    requestId,
                    surface: 'assistant',
                    templateIds: vetoes.map((v) => v.templateId),
                    names: vetoes.map((v) => v.name),
                });
                this.deps.events.emit(EVENTS.NOTIFICATION, {
                    message: reason,
                    type: 'warning',
                });
                return {
                    content: '[Response blocked by exception]',
                    toolCalls: used,
                    rounds: loop.rounds,
                };
            }
        }

        this.deps.events.emit(EVENTS.ASSISTANT_DONE, {
            requestId,
            content: finalContent,
            toolCalls: loop.toolCalls,
            rounds: loop.rounds,
            cancelled,
        });

        // The assistant is an agent of the topology: its turns feed the same
        // per-agent statistics the admin shows for every other agent.
        this.deps.events.emit(EVENTS.COGNITIVE_STEP_COMPLETED, {
            nodeId: this.deps.agentId,
            traceId: requestId,
            status: 'done',
            duration: Date.now() - startedAt,
            output: loop.content,
            provider: route.provider ?? 'auto',
            model: route.model ?? 'auto',
        });

        if (cancelled) {
            await this.recordInterrupted(req.text, used);
        } else {
            await this.recordExperience(req.text, finalContent, used);
        }

        return {
            content: finalContent,
            toolCalls: used,
            rounds: loop.rounds,
        };
    }

    /**
     * Trim the tool catalog to what the question is about.
     *
     * The full catalog has ~100 capabilities; sending all of them on every
     * turn wastes tokens and makes the model's tool choice noisier. Core
     * system tools (panel list, self, navigation, status) are always kept;
     * the rest are ranked by lexical overlap with the question. If filtering
     * leaves fewer than 15 tools the whole catalog is kept as a fallback so
     * no capability is ever hidden.
     */
    private selectRelevantTools(
        definitions: Array<{
            type: 'function';
            function: { name: string; description: string; parameters: Record<string, unknown> };
        }>,
        question: string,
    ): Array<{
        type: 'function';
        function: { name: string; description: string; parameters: Record<string, unknown> };
    }> {
        const CORE_TOOLS = new Set([
            'panel.list',
            'system.self',
            'system.status',
            'navigation.open',
        ]);
        if (definitions.length <= 25) return definitions;

        const words = question
            .toLowerCase()
            .split(/\s+/)
            .map((w) => w.replace(/[^a-zа-яё0-9_-]/g, ''))
            .filter((w) => w.length > 3);

        const scored = definitions.map((d) => {
            const haystack = `${d.function.name} ${d.function.description}`.toLowerCase();
            let score = 0;
            for (const w of words) {
                if (haystack.includes(w)) score += 2;
            }
            if (CORE_TOOLS.has(d.function.name)) score += 100;
            return { d, score };
        });

        const ranked = scored
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .map((x) => x.d);

        const merged = [...new Map(ranked.map((d) => [d.function.name, d])).values()];
        if (merged.length < 15) return definitions;
        return merged.slice(0, 40);
    }

    /**
     * Write the turn into the diary.
     *
     * The entry is deliberately thin: what was asked, which actions ran and
     * what the answer was. Lessons and mistakes are written by the assistant
     * itself (the `diary.write` action) — the harness only records the trace.
     */
    private async recordInterrupted(question: string, toolCalls: string[]): Promise<void> {
        const diary = this.deps.diary;
        if (!diary) return;
        try {
            await diary.write({
                kind: 'interrupted',
                text: question.slice(0, 240),
                evidence: toolCalls.length ? `actions: ${toolCalls.join(', ')}` : 'no actions',
                outcome: 'partial',
                importance: 0.4,
            });
        } catch (e) {
            LOGGER.warn('Assistant', 'diary interrupted write failed', {
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }

    private async recordExperience(
        question: string,
        answer: string,
        toolCalls: string[],
    ): Promise<void> {
        const diary = this.deps.diary;
        if (!diary) return;
        try {
            const recent = diary.recent(1);
            const lastText = recent[0]?.text ?? '';
            if (lastText && question.slice(0, 240) === lastText) {
                // identical question just recorded — skip the duplicate
                return;
            }
            await diary.write({
                kind: toolCalls.length > 0 ? 'action' : 'answer',
                text: question.slice(0, 240),
                evidence: [
                    toolCalls.length ? `actions: ${toolCalls.join(', ')}` : 'no actions',
                    answer.slice(0, 400),
                ].join(' | '),
                outcome: answer ? 'success' : 'partial',
                importance: toolCalls.length > 0 ? 0.55 : 0.35,
            });
        } catch (e) {
            LOGGER.warn('Assistant', 'diary write failed', {
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }
}
