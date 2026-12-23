/**
 * Phase 78 browser recovery integration tests.
 *
 * Exercises the registered recovery actions through AssistantService's real
 * permission/approval gate, using a minimal kernel container.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerPhase78 } from './phase78-assistant';
import { AssistantService } from '../services/assistant/assistant-service';
import { BrowserOperationError } from '../services/browser/browser-use-service';
import { AssistantActionRegistry } from '../services/assistant/assistant-action-registry';
import type { ProjectKnowledgeService } from '../services/assistant/project-knowledge-service';
import type { IEventBus } from '../types/interfaces';
import type { IToolApprovalService } from '../contracts/tool-approval';
import type { AgentPermissionService } from '../services/permissions/permission-service';
import type { IDistributedLock } from '../contracts/cross-tab-lock';
import type { IAuditService } from '../contracts/ops';

const OPERATION_ID = '0123456789abcdef0123456789abcdef';
const MARKER_KEY = 'assistant.browser.uncertain.v2';

function makeLock(fenceResults: Array<boolean | Promise<boolean>> = []) {
    let held = false;
    const lock = {
        resourceId: 'chat:assistant-browser-mutations' as const,
        ownerId: 'phase78-recovery-test',
        acquiredAt: Date.now(),
        ttl: 120_000,
        heartbeatAt: Date.now(),
        fencingToken: 1,
    };
    return {
        acquire: vi.fn(async () => {
            held = true;
            return { lock };
        }),
        release: vi.fn(async () => { held = false; }),
        isFenceValid: vi.fn(async () => held && (fenceResults.length ? await fenceResults.shift()! : true)),
        heartbeat: vi.fn(async () => held),
        isLocked: vi.fn(async () => held),
        getOwner: vi.fn(async () => held ? 'phase78-recovery-test' : null),
        onEvent: vi.fn(() => () => {}),
        destroy: vi.fn(),
    };
}

function makeHarness(opts: { approval: 'allow' | 'deny'; pageTexts?: string[]; sidecarStatuses?: string[]; fenceResults?: Array<boolean | Promise<boolean>> }) {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
    });
    values.set(MARKER_KEY, JSON.stringify({
        version: 2,
        action: 'assistant.browser.click',
        operationId: OPERATION_ID,
        recordedAt: 123,
    }));

    const events = { emit: vi.fn(), on: vi.fn(), off: vi.fn(), emitOnce: vi.fn() };
    const pageTexts = [...(opts.pageTexts ?? ['Account overview'])];
    const readPage = vi.fn(async () => ({
        urlOrigin: 'https://example.test',
        text: pageTexts.length > 1 ? pageTexts.shift()! : pageTexts[0]!,
        truncated: false,
    }));
    const sidecarStatuses = [...(opts.sidecarStatuses ?? ['completed'])];
    const browser = {
        inspectOperation: vi.fn(async () => sidecarStatuses.length > 1 ? sidecarStatuses.shift()! : sidecarStatuses[0]!),
        readPage,
        snapshot: vi.fn(),
        act: vi.fn(),
        clickSemantic: vi.fn(),
        fillSemantic: vi.fn(),
    };
    const lock = makeLock(opts.fenceResults);
    const audit = {
        append: vi.fn(async (_agent: string, _event: string, _action: string, _detail: string) => ({})),
        list: vi.fn(),
        verify: vi.fn(),
    };
    const knowledge = {
        context: vi.fn(async () => ({ hits: [], markdown: '' })),
        panelsMatching: vi.fn(() => []),
    };
    const navigation = {};
    const panelCatalog = { list: () => [], panels: () => [], get: () => undefined };
    const instances = new Map<string, unknown>([
        ['eventBus', events],
        ['projectKnowledgeService', knowledge],
        ['assistantNavigationService', navigation],
        ['panelActionRegistry', panelCatalog],
        ['browserUseService', browser],
        ['distributedLock', lock],
        ['auditService', audit],
    ]);
    const factories = new Map<string, (container: never) => unknown>();
    const container = {
        has: (id: string) => instances.has(id) || factories.has(id),
        get: (id: string) => {
            if (instances.has(id)) return instances.get(id);
            const factory = factories.get(id);
            if (!factory) throw new Error('Missing test dependency: ' + id);
            const instance = factory(container as never);
            instances.set(id, instance);
            return instance;
        },
        registerFactory: (id: string, factory: (container: never) => unknown) => {
            factories.set(id, factory);
        },
    };
    registerPhase78(
        {
            register: (id, factory) => container.registerFactory(id, factory as never),
            get: <T,>(id: string) => container.get(id) as T,
            asDeps: <T,>(value: unknown) => value as T,
        },
        { container, eventBus: events, registerWithLifecycle: () => {} } as never,
    );
    const actions = container.get('assistantActionRegistry') as AssistantActionRegistry;

    const approvals: unknown[] = [];
    const approvalService = {
        request: vi.fn(async (request: unknown) => {
            approvals.push(request);
            return opts.approval;
        }),
    };
    const permissionService = {
        evaluate: vi.fn(async () => ({ effect: 'allow', reason: 'profile allows' })),
    };
    const llmCalls: unknown[][] = [];
    let llmCall = 0;
    const llm = {
        sendMessage: vi.fn(async (messages: unknown[]) => {
            llmCalls.push(messages);
            if (llmCall++ === 0) {
                return {
                    content: '',
                    toolCalls: [{
                        id: 'inspect',
                        type: 'function',
                        function: { name: 'assistant.browser.recovery.inspect', arguments: '{}' },
                    }],
                    latency: 1,
                    tokens: 1,
                };
            }
            if (llmCall === 2) {
                const toolResult = [...(messages as Array<{ role?: string; content?: string }>)]
                    .reverse()
                    .find((message) => message.role === 'tool')?.content ?? '';
                const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(toolResult)?.[1];
                if (!ticket) {
                    return { content: 'Inspection did not produce a release ticket.', latency: 1, tokens: 1 };
                }
                return {
                    content: '',
                    toolCalls: [{
                        id: 'release',
                        type: 'function',
                        function: {
                            name: 'assistant.browser.recovery.release',
                            arguments: JSON.stringify({ ticket }),
                        },
                    }],
                    latency: 1,
                    tokens: 1,
                };
            }
            return { content: 'Recovery flow finished.', latency: 1, tokens: 1 };
        }),
    };
    const service = new AssistantService({
        llm: llm as never,
        actions,
        knowledge: knowledge as unknown as ProjectKnowledgeService,
        events: events as unknown as IEventBus,
        agentId: 'assistant',
        browserMutationLock: lock as unknown as IDistributedLock,
        audit: audit as unknown as IAuditService,
        permissionService: permissionService as unknown as AgentPermissionService,
        approvalService: approvalService as unknown as IToolApprovalService,
    });
    return { values, browser, lock, audit, approvals, approvalService, permissionService, llm, service, actions };
}

describe('phase78-assistant browser recovery', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('builds durable browser bindings without storing navigation, link, or field secrets', async () => {
        const h = makeHarness({ approval: 'allow' });
        const navigate = h.actions.get('assistant.browser.navigate');
        const click = h.actions.get('assistant.browser.click');
        const fill = h.actions.get('assistant.browser.fill');
        expect(navigate?.approvalBindingInput).toBeTypeOf('function');
        expect(click?.approvalBindingInput).toBeTypeOf('function');
        expect(fill?.approvalBindingInput).toBeTypeOf('function');

        const navBinding = await navigate!.approvalBindingInput!({
            url: 'https://example.test/path?token=nav-secret',
        }) as Record<string, unknown>;
        expect(navBinding.urlSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(JSON.stringify(navBinding)).not.toContain('nav-secret');

        const clickBinding = await click!.approvalBindingInput!({
            snapshotId: OPERATION_ID,
            ref: 'e2',
            expectedRole: 'link',
            expectedName: 'Private link label',
            expectedOrigin: 'https://example.test',
            expectedHrefPreview: 'https://example.test/path?token=link-secret',
        }) as Record<string, unknown>;
        expect(clickBinding.hrefSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(JSON.stringify(clickBinding)).not.toContain('link-secret');

        const fillBinding = await fill!.approvalBindingInput!({
            snapshotId: OPERATION_ID,
            ref: 'e3',
            expectedRole: 'textbox',
            expectedName: 'Search',
            expectedOrigin: 'https://example.test',
            expectedInputKind: 'text',
            value: 'private form value',
        }) as Record<string, unknown>;
        expect(fillBinding.valueSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(JSON.stringify(fillBinding)).not.toContain('private form value');
    });

    it('inspects, requests explicit approval, and releases only the exact quarantine marker', async () => {
        const h = makeHarness({ approval: 'allow' });
        const result = await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(result.toolCalls).toContain('assistant.browser.recovery.inspect');
        expect(result.toolCalls).toContain('assistant.browser.recovery.release');
        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.approvals[0]).toMatchObject({
            toolId: 'assistant.browser.recovery.release',
            action: 'tool:write',
        });
        expect(h.values.has(MARKER_KEY)).toBe(false);
        expect(h.browser.inspectOperation).toHaveBeenCalledTimes(2);
        expect(h.browser.readPage).toHaveBeenCalledTimes(3);
        expect(h.audit.append).toHaveBeenCalledTimes(4);
        expect(h.browser.act).not.toHaveBeenCalled();
        expect(h.browser.clickSemantic).not.toHaveBeenCalled();
        expect(h.browser.fillSemantic).not.toHaveBeenCalled();
    });

    it('keeps quarantine active when approval is denied', async () => {
        const h = makeHarness({ approval: 'deny' });
        await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.lock.acquire).not.toHaveBeenCalled();
        expect(h.audit.append).toHaveBeenCalledTimes(1); // read-only inspection trace; no release intent
    });


    it('does not issue a release approval when Sidecar status is unknown', async () => {
        const h = makeHarness({ approval: 'allow', sidecarStatuses: ['unknown'] });
        const result = await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(result.toolCalls).toContain('assistant.browser.recovery.inspect');
        expect(result.toolCalls).not.toContain('assistant.browser.recovery.release');
        expect(h.approvalService.request).not.toHaveBeenCalled();
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1);
    });

    it('refuses release when Sidecar status changes after inspection', async () => {
        const h = makeHarness({ approval: 'allow', sidecarStatuses: ['completed', 'unknown'] });
        await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // inspection trace only; no release intent
        expect(h.browser.act).not.toHaveBeenCalled();
    });


    it('consumes a recovery ticket after one release attempt and rejects replay', async () => {
        const h = makeHarness({ approval: 'allow' });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();

        const first = await h.actions.run('assistant.browser.recovery.release', { ticket });
        expect(first.ok).toBe(true);
        expect(h.values.has(MARKER_KEY)).toBe(false);

        const replay = await h.actions.run('assistant.browser.recovery.release', { ticket });
        expect(replay.ok).toBe(false);
        expect(replay.detail).toContain('ticket missing or expired');
        expect(h.lock.acquire).toHaveBeenCalledTimes(1);
    });

    it('refuses release when the exact marker revision is replaced after inspection', async () => {
        const h = makeHarness({ approval: 'allow' });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();

        h.values.set(MARKER_KEY, JSON.stringify({
            version: 2,
            action: 'assistant.browser.click',
            operationId: OPERATION_ID,
            recordedAt: 124,
        }));
        const release = await h.actions.run('assistant.browser.recovery.release', { ticket });

        expect(release.ok).toBe(false);
        expect(release.detail).toContain('marker changed since inspection');
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).not.toHaveBeenCalled(); // direct registry invocation has no Assistant turn audit
    });

    it('keeps quarantine active when the fencing lease is lost immediately before clear', async () => {
        // withBrowserMutationSerialization validates once on acquisition,
        // once before audit intent, and once again immediately before clear.
        const h = makeHarness({ approval: 'allow', fenceResults: [true, true, false] });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();

        const release = await h.actions.run('assistant.browser.recovery.release', { ticket });

        expect(release.ok).toBe(false);
        expect(release.detail).toContain('lease is no longer valid');
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // durable release intent only; direct registry invocation
    });

    it('keeps quarantine active when the durable release-intent audit append fails', async () => {
        const h = makeHarness({ approval: 'allow' });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();
        h.audit.append.mockRejectedValueOnce(new Error('audit storage unavailable'));

        const release = await h.actions.run('assistant.browser.recovery.release', { ticket });

        expect(release.ok).toBe(false);
        expect(release.detail).toContain('audit storage unavailable');
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.lock.release).toHaveBeenCalledTimes(1);
    });

    it('keeps a successful marker clear when only the completion audit append fails', async () => {
        const h = makeHarness({ approval: 'allow' });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();
        h.audit.append.mockImplementation(async (_agent, event) => {
            if (event === 'assistant:browser:recovery:released') throw new Error('completion audit unavailable');
            return {};
        });

        const release = await h.actions.run('assistant.browser.recovery.release', { ticket });

        expect(release.ok).toBe(true);
        expect(h.values.has(MARKER_KEY)).toBe(false);
        expect(h.audit.append).toHaveBeenCalledTimes(2);
        expect(h.lock.release).toHaveBeenCalledTimes(1);
    });

    it('keeps quarantine active when the approval service throws', async () => {
        const h = makeHarness({ approval: 'allow' });
        h.approvalService.request.mockRejectedValue(new Error('approval channel unavailable'));

        await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.lock.acquire).not.toHaveBeenCalled();
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // inspection trace only
    });

    it('preserves Sidecar operation identity when semantic click or fill throws after dispatch', async () => {
        const h = makeHarness({ approval: 'allow' });
        h.browser.fillSemantic.mockRejectedValue(new BrowserOperationError(OPERATION_ID, 'response body unavailable'));
        h.browser.clickSemantic.mockRejectedValue(new BrowserOperationError(OPERATION_ID, 'response body unavailable'));

        const fill = await h.actions.run('assistant.browser.fill', {
            snapshotId: '0123456789abcdef0123456789abcdef',
            ref: 'e1',
            expectedRole: 'textbox',
            expectedName: 'Email',
            expectedOrigin: 'https://example.test',
            expectedInputKind: 'text',
            value: 'user@example.test',
        });
        const click = await h.actions.run('assistant.browser.click', {
            snapshotId: '0123456789abcdef0123456789abcdef',
            ref: 'e1',
            expectedRole: 'link',
            expectedName: 'Account',
            expectedOrigin: 'https://example.test',
            expectedHrefPreview: 'https://example.test/account',
        });

        expect(fill).toMatchObject({ ok: false, operationId: OPERATION_ID });
        expect(click).toMatchObject({ ok: false, operationId: OPERATION_ID });
    });

    it('does not request approval when cancellation arrives during permission evaluation', async () => {
        const h = makeHarness({ approval: 'allow' });
        const controller = new AbortController();
        h.permissionService.evaluate.mockImplementation(async () => {
            controller.abort();
            return { effect: 'allow', reason: 'profile allows' };
        });

        await h.service.ask({
            text: 'inspect browser recovery quarantine and release it',
            signal: controller.signal,
        });

        expect(h.approvalService.request).not.toHaveBeenCalled();
        expect(h.lock.acquire).not.toHaveBeenCalled();
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).not.toHaveBeenCalled(); // cancelled before tool execution
    });

    it('does not execute or acquire a browser lock when approval resolves after turn cancellation', async () => {
        const h = makeHarness({ approval: 'allow' });
        const controller = new AbortController();
        h.approvalService.request.mockImplementation(async () => {
            controller.abort();
            return 'allow';
        });

        await h.service.ask({
            text: 'inspect browser recovery quarantine and release it',
            signal: controller.signal,
        });

        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.lock.acquire).not.toHaveBeenCalled();
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // inspection trace only
    });

    it('keeps quarantine active when cancellation arrives during the final fencing check', async () => {
        let resolveFinalFence!: (valid: boolean) => void;
        const finalFence = new Promise<boolean>((resolve) => { resolveFinalFence = resolve; });
        const h = makeHarness({ approval: 'allow', fenceResults: [true, true, finalFence] });
        const inspection = await h.actions.run('assistant.browser.recovery.inspect');
        const ticket = /recovery ticket was prepared: ([a-f0-9]{32})/i.exec(inspection.detail)?.[1];
        expect(ticket).toBeTruthy();

        const controller = new AbortController();
        const releasePromise = h.actions.run('assistant.browser.recovery.release', { ticket }, { signal: controller.signal });
        await vi.waitFor(() => expect(h.lock.isFenceValid).toHaveBeenCalledTimes(3));

        controller.abort();
        resolveFinalFence(true);
        const release = await releasePromise;

        expect(release.ok).toBe(false);
        expect(release.detail).toContain('cancelled before clear');
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // release intent is durable; marker remains
    });

    it('refuses release when page evidence changes after inspection', async () => {
        const h = makeHarness({
            approval: 'allow',
            pageTexts: ['Account overview', 'A different account state'],
        });
        await h.service.ask({ text: 'inspect browser recovery quarantine and release it' });

        expect(h.approvalService.request).toHaveBeenCalledTimes(1);
        expect(h.values.has(MARKER_KEY)).toBe(true);
        expect(h.audit.append).toHaveBeenCalledTimes(1); // inspection trace only; no release intent
        expect(h.browser.act).not.toHaveBeenCalled();
    });
});
