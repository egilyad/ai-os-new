/**
 * BrowserUseService tests (Phase 70) — executor wiring over governance layers.
 * Verifies: task validation, sensitive-pattern block, direct-sidecar POST,
 * gateway 2-step flow, not-configured error. No real network (fetch stubbed).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BrowserUseService } from './browser-use-service';

function fakeBus() {
    return { emit: vi.fn(), on: vi.fn(), off: vi.fn() } as never;
}

function jsonResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
        json: async () => body,
    } as Response;
}

describe('BrowserUseService (phase70)', () => {
    const realFetch = globalThis.fetch;

    beforeEach(() => {
        vi.unstubAllGlobals();
    });

    afterEach(() => {
        globalThis.fetch = realFetch;
        vi.unstubAllGlobals();
    });

    it('throws when neither sidecar nor gateway is configured', async () => {
        // Явный пустой конфиг: фолбэк НЕ применяется (пусто значит пусто).
        const svc = new BrowserUseService({ events: fakeBus(), getConfig: () => ({}) });
        expect(svc.isConfigured()).toBe(false);
        await expect(svc.execute('open https://example.com')).rejects.toThrow(/not configured/);
        await svc.destroy();
    });

    it('defaults to localhost sidecar when nothing is stored', async () => {
        const svc = new BrowserUseService({ events: fakeBus() });
        expect(svc.isConfigured()).toBe(true);
        expect(svc.describe()).toContain('http://localhost:3100/execute');
        await svc.destroy();
    });

    it('large screenshots survive transport intact (no truncation breakage)', async () => {
        const big = 'iVBOR'.repeat(20000); // 100K chars of screenshot
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                status: 200,
                text: async () =>
                    JSON.stringify({
                        screenshot: big,
                        actions: [{ goto: 'https://example.com' }],
                        finalState: { url: 'https://example.com', title: 'Example', mode: 'x' },
                    }),
            })),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const res = await svc.execute('open https://example.com');
        expect(res.screenshot).toBe(big);
        expect(res.finalState).toMatchObject({ title: 'Example' });
        await svc.destroy();
    });

    it('recovers screenshot from JSON with surrounding noise', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                status: 200,
                text: async () =>
                    `prefix-noise {"screenshot": "iVBORw0K", "finalState": {}} trailing`,
            })),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const res = await svc.execute('open https://example.com');
        expect(res.screenshot).toBe('iVBORw0K');
        await svc.destroy();
    });

    it('unreachable sidecar fails with a runnable hint, not bare fetch error', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                throw new Error('fetch failed');
            }),
        );
        const svc = new BrowserUseService({ events: fakeBus() });
        await expect(svc.execute('open https://example.com')).rejects.toThrow(
            /browser:sidecar/,
        );
        await svc.destroy();
    });

    it('blocks sensitive patterns in task (harness policy reuse)', async () => {
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.execute('type my password 123 into the form')).rejects.toThrow(
            /sensitive/,
        );
        await expect(svc.execute('   ')).rejects.toThrow(/task is required/);
        await svc.destroy();
    });

    it('POSTs task to sidecar and parses JSON result', async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            expect(body['task']).toContain('example.com');
            expect(body['maxSteps']).toBe(15);
            return jsonResponse({
                screenshot: 'iVBORw0KGgo=',
                actions: ['goto'],
                finalState: 'done',
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        expect(svc.isConfigured()).toBe(true);
        const res = await svc.execute('open https://example.com and screenshot', {
            ticketId: 'sbx-1',
        });
        expect(res.ok).toBe(true);
        expect(res.via).toBe('sidecar');
        expect(res.screenshot).toBe('iVBORw0KGgo=');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('http://localhost:3100/execute');
        expect(init.redirect).toBe('manual');
        await svc.destroy();
    });

    it('sidecar HTTP error surfaces as throw', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse('timeout', 500)),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.execute('open https://example.com')).rejects.toThrow(/HTTP 500/);
        await svc.destroy();
    });

    it('gateway mode: creates run then executes with browser-use adapter', async () => {
        const calls: Array<{ url: string; body: unknown }> = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string, init?: RequestInit) => {
                const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
                calls.push({ url, body });
                if (url.endsWith('/runs')) return jsonResponse({ run: { id: 'run-1' } });
                expect(body['adapter'] as string).toBe('browser-use');
                return jsonResponse({
                    stdout: JSON.stringify({ screenshot: 'iVBOR', actions: [] }),
                });
            }),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({
                gatewayUrl: 'http://localhost:3001',
                gatewaySecret: 's3cr3t',
                companyId: 'co-1',
            }),
        });
        const res = await svc.execute('open https://example.com');
        expect(res.via).toBe('gateway');
        expect(res.screenshot).toBe('iVBOR');
        expect(calls).toHaveLength(2);
        expect(calls[0]?.url).toContain('/api/companies/co-1/runs');
        expect(calls[1]?.url).toContain('/api/runs/run-1/execute');
        await svc.destroy();
    });

    it('clamps maxSteps to 1..50', async () => {
        let seenMax = 0;
        vi.stubGlobal(
            'fetch',
            vi.fn(async (_url: string, init?: RequestInit) => {
                seenMax = (JSON.parse(String(init?.body)) as { maxSteps: number }).maxSteps;
                return jsonResponse({ ok: true });
            }),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await svc.execute('open https://example.com', { maxSteps: 999 });
        expect(seenMax).toBe(50);
        await svc.destroy();
    });

    it('read-only semantic snapshot validates and bounds sidecar elements', async () => {
        const fetchMock = vi.fn(async (url: string) => {
            expect(url).toBe('http://localhost:3100/snapshot');
            return jsonResponse({
                snapshotId: '0123456789abcdef0123456789abcdef',
                urlOrigin: 'https://example.com',
                elements: [
                    { ref: 'e1', role: 'button', name: 'Continue', disabled: false },
                    { ref: 'e2', role: 'textbox', name: 'Search', disabled: false, inputKind: 'text' },
                    { ref: 'bad-ref', role: 'button', name: 'Ignored', disabled: false },
                    { ref: 'e4', role: 'button', name: 'x'.repeat(121), disabled: false },
                    { ref: 'e5', role: 'button', name: 'Disabled', disabled: true },
                ],
                truncated: false,
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const snapshot = await svc.snapshot();
        expect(snapshot.snapshotId).toBe('0123456789abcdef0123456789abcdef');
        expect(snapshot.urlOrigin).toBe('https://example.com');
        expect(snapshot.elements).toEqual([
            { ref: 'e1', role: 'button', name: 'Continue', disabled: false, untrusted: true },
            { ref: 'e2', role: 'textbox', name: 'Search', disabled: false, inputKind: 'text', untrusted: true },
            { ref: 'e5', role: 'button', name: 'Disabled', disabled: true, untrusted: true },
        ]);
        await svc.destroy();
    });

    it('cancels the bounded read-only operation-status lookup with the Assistant turn', async () => {
        const controller = new AbortController();
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            const signal = init?.signal as AbortSignal;
            return await new Promise<Response>((_resolve, reject) => {
                signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const inspection = svc.inspectOperation('0123456789abcdef0123456789abcdef', { signal: controller.signal });
        controller.abort();

        await expect(inspection).rejects.toThrow(/inspection cancelled/i);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });

    it('readPage returns bounded visible text and validates the origin', async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            expect(url).toBe('http://localhost:3100/read');
            expect(JSON.parse(String(init?.body))).toEqual({ maxChars: 12000 });
            return jsonResponse({
                urlOrigin: 'https://example.com',
                text: 'Visible article text',
                truncated: false,
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.readPage()).resolves.toEqual({
            urlOrigin: 'https://example.com',
            text: 'Visible article text',
            truncated: false,
        });
        await svc.destroy();
    });

    it('readPage rejects malformed origins and text beyond the requested cap', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
            urlOrigin: 'https://example.com/path?secret=1',
            text: 'x'.repeat(12001),
            truncated: true,
        })));
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.readPage()).rejects.toThrow(/invalid page-read result|invalid page-read origin/i);
        await svc.destroy();
    });

    it('fillSemantic sends one exact approved field and value to the sidecar', async () => {
        let observedOperationId = '';
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            observedOperationId = new Headers(init?.headers).get('X-Browser-Operation-Id') ?? '';
            expect(url).toBe('http://localhost:3100/fill');
            expect(JSON.parse(String(init?.body))).toEqual({
                snapshotId: '0123456789abcdef0123456789abcdef',
                ref: 'e2',
                expectedRole: 'textbox',
                expectedName: 'Search',
                expectedOrigin: 'https://example.com',
                expectedInputKind: 'text',
                value: 'multi agent systems',
                allowedDomains: undefined,
            });
            return jsonResponse({
                ok: true,
                output: "Filled textbox 'Search' (text, 19 characters); form was not submitted",
                screenshot: 'iVBOR=',
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.fillSemantic(
            '0123456789abcdef0123456789abcdef',
            'e2',
            'textbox',
            'Search',
            'https://example.com',
            'text',
            'multi agent systems',
        )).resolves.toMatchObject({
            operationId: expect.stringMatching(/^[a-f0-9]{32}$/),
            ok: true,
            via: 'sidecar',
            action: 'semantic_fill',
            output: "Filled textbox 'Search' (text, 19 characters); form was not submitted",
            screenshot: 'iVBOR=',
        });
        expect(observedOperationId).toMatch(/^[a-f0-9]{32}$/);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });

    it('reconciles a response-body transport failure without replaying a browser mutation', async () => {
        let operationId = '';
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (url.endsWith('/fill')) {
                operationId = new Headers(init?.headers).get('X-Browser-Operation-Id') ?? '';
                return {
                    ok: true,
                    status: 200,
                    text: async () => { throw new TypeError('response stream interrupted'); },
                } as unknown as Response;
            }
            expect(url).toBe(`http://localhost:3100/operation/${operationId}`);
            return jsonResponse({ operationId, status: 'completed' });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.fillSemantic(
            '0123456789abcdef0123456789abcdef',
            'e2',
            'textbox',
            'Search',
            'https://example.com',
            'text',
            'multi agent systems',
        )).rejects.toMatchObject({
            operationId: expect.stringMatching(/^[a-f0-9]{32}$/),
            message: expect.stringMatching(/response body unavailable; status=completed; inspect the page before retrying/i),
        });
        expect(operationId).toMatch(/^[a-f0-9]{32}$/);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[0]).toContain('/fill');
        expect((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[0]).toContain('/operation/');
        await svc.destroy();
    });

    it('rejects sensitive field kinds, invalid refs, and oversized values before transport', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const base = ['0123456789abcdef0123456789abcdef', 'e1', 'textbox', 'Search', 'https://example.com'] as const;
        await expect(svc.fillSemantic(...base, 'password', 'secret')).rejects.toThrow(/invalid semantic/i);
        await expect(svc.fillSemantic(...base, 'text', 'x'.repeat(2001))).rejects.toThrow(/invalid semantic/i);
        expect(fetchMock).not.toHaveBeenCalled();
        await svc.destroy();
    });

    it('clickSemantic sends one exact approved link target to the sidecar', async () => {
        let observedClickOperationId = '';
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            observedClickOperationId = new Headers(init?.headers).get('X-Browser-Operation-Id') ?? '';
            expect(url).toBe('http://localhost:3100/click');
            expect(JSON.parse(String(init?.body))).toEqual({
                snapshotId: '0123456789abcdef0123456789abcdef',
                ref: 'e2',
                expectedRole: 'link',
                expectedName: 'Documentation',
                expectedOrigin: 'https://example.com',
                expectedHrefPreview: 'https://example.com/docs',
                allowedDomains: undefined,
            });
            return jsonResponse({
                ok: true,
                output: 'Activated same-origin link e2; current origin https://example.com',
                screenshot: 'iVBOR=',
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.clickSemantic(
            '0123456789abcdef0123456789abcdef',
            'e2',
            'link',
            'Documentation',
            'https://example.com',
            'https://example.com/docs',
        )).resolves.toMatchObject({
            operationId: expect.stringMatching(/^[a-f0-9]{32}$/),
            ok: true,
            via: 'sidecar',
            action: 'semantic_click',
            output: 'Activated same-origin link e2; current origin https://example.com',
            screenshot: 'iVBOR=',
        });
        expect(observedClickOperationId).toMatch(/^[a-f0-9]{32}$/);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });

    it('rejects non-link semantic click targets before contacting the sidecar', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.clickSemantic(
            '0123456789abcdef0123456789abcdef',
            'e1',
            'button',
            'Continue',
            'https://example.com',
            'https://example.com/continue',
        )).rejects.toThrow(/invalid semantic/i);
        expect(fetchMock).not.toHaveBeenCalled();
        await svc.destroy();
    });

    it('rejects malformed semantic refs before contacting the sidecar', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.resolveRef('bad-id', 'e1')).rejects.toThrow(/invalid semantic/i);
        await expect(svc.resolveRef('0123456789abcdef0123456789abcdef', 'selector')).rejects.toThrow(/invalid semantic/i);
        expect(fetchMock).not.toHaveBeenCalled();
        await svc.destroy();
    });
    it('revalidates a semantic ref without performing a browser action', async () => {
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            expect(url).toBe('http://localhost:3100/resolve');
            expect(JSON.parse(String(init?.body))).toEqual({
                snapshotId: '0123456789abcdef0123456789abcdef',
                ref: 'e2',
                allowedDomains: undefined,
            });
            return jsonResponse({
                snapshotId: '0123456789abcdef0123456789abcdef',
                ref: 'e2', role: 'button', name: 'Continue', valid: true,
            });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.resolveRef('0123456789abcdef0123456789abcdef', 'e2')).resolves.toEqual({
            snapshotId: '0123456789abcdef0123456789abcdef',
            ref: 'e2', role: 'button', name: 'Continue', valid: true,
        });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });

    it('rejects stale semantic refs surfaced by the sidecar', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
            detail: 'element reference is ambiguous or stale; request a fresh snapshot',
        }, 409)));
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.resolveRef('0123456789abcdef0123456789abcdef', 'e1')).rejects.toThrow(/stale/i);
        await svc.destroy();
    });
    it('rejects a malformed snapshot origin and id', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
            snapshotId: 'not-a-snapshot-id',
            urlOrigin: 'javascript:alert(1)',
            elements: [],
            truncated: false,
        })));
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.snapshot()).rejects.toThrow(/invalid semantic snapshot/i);
        await svc.destroy();
    });

    it('semantic snapshot abort propagates to the sidecar request', async () => {
        const controller = new AbortController();
        let requestSignal: AbortSignal | undefined;
        vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
            requestSignal = init?.signal as AbortSignal;
            return new Promise((_resolve, reject) => {
                requestSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
            });
        }) as unknown as typeof fetch);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const pending = svc.snapshot({ signal: controller.signal });
        controller.abort();
        await expect(pending).rejects.toThrow(/aborted/i);
        expect(requestSignal?.aborted).toBe(true);
        await svc.destroy();
    });

    it('act: POSTs to /act with action+params and parses output/screenshot', async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            expect(body['action']).toBe('click_selector');
            expect(body['selector']).toBe('#buy');
            return jsonResponse({ output: 'clicked selector #buy', screenshot: 'iVBOR=' });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const res = await svc.act('click_selector', { selector: '#buy' });
        expect(res.ok).toBe(true);
        expect(res.via).toBe('sidecar');
        expect(res.output).toBe('clicked selector #buy');
        expect(res.screenshot).toBe('iVBOR=');
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('http://localhost:3100/act');
        expect(init.redirect).toBe('manual');
        expect(new Headers(init.headers).get('X-Browser-Operation-Id')).toBe(res.operationId);
        await svc.destroy();
    });

    it('act: schema extraction forwards schema object', async () => {
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            expect(body['action']).toBe('extract_schema');
            expect((body['schema'] as Record<string, string>)['price']).toBe('#price');
            return jsonResponse({ output: '{"price":"990 ₽"}' });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const res = await svc.act('extract_schema', { schema: { price: '#price' } });
        expect(res.output).toContain('990 ₽');
        await svc.destroy();
    });

    it('act: unreachable sidecar fails with runnable hint', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => {
                throw new Error('fetch failed');
            }),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.act('click_selector', { selector: '#buy' })).rejects.toMatchObject({
            operationId: expect.stringMatching(/^[a-f0-9]{32}$/),
            message: expect.stringMatching(/npm run browser:sidecar/),
        });
        await svc.destroy();
    });

    it('act: surfaces sidecar action-level errors returned with HTTP 200', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({
                output: 'goto',
                error: 'navigation timed out',
                screenshot: 'iVBOR=',
            })),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.act('goto', { url: 'https://example.com' })).rejects.toThrow(/navigation timed out/);
        await svc.destroy();
    });

    it('act: keeps its linked abort signal active while reading the response body', async () => {
        const controller = new AbortController();
        let requestSignal: AbortSignal | undefined;
        let operationId = '';
        const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
            if (url.endsWith('/act')) {
                requestSignal = init?.signal as AbortSignal;
                operationId = new Headers(init?.headers).get('X-Browser-Operation-Id') ?? '';
                return {
                    ok: true,
                    status: 200,
                    text: async () => await new Promise<string>((_resolve, reject) => {
                        requestSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
                    }),
                } as Response;
            }
            expect(url).toBe(`http://localhost:3100/operation/${operationId}`);
            return jsonResponse({ operationId, status: 'uncertain' });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });

        const pending = svc.act('goto', { url: 'https://example.com' }, { signal: controller.signal });
        await vi.waitFor(() => expect(requestSignal).toBeDefined());
        await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        controller.abort();

        await expect(pending).rejects.toMatchObject({
            operationId: expect.stringMatching(/^[a-f0-9]{32}$/),
            message: expect.stringMatching(/response body unavailable; status=uncertain/i),
        });
        expect(requestSignal?.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2); // one mutation request, one read-only status lookup
        expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[0]).toContain('/act');
        expect((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[0]).toContain('/operation/');
        await svc.destroy();
    });

    it('act: propagates Assistant cancellation to the sidecar request', async () => {
        const controller = new AbortController();
        let requestSignal: AbortSignal | undefined;
        vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
            requestSignal = init?.signal as AbortSignal;
            return new Promise((_resolve, reject) => {
                requestSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
            });
        }) as unknown as typeof fetch);
        const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
            requestSignal = init?.signal as AbortSignal;
            return new Promise((_resolve, reject) => {
                if (requestSignal?.aborted) {
                    reject(new DOMException('aborted', 'AbortError'));
                    return;
                }
                requestSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
            });
        });
        vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const pending = svc.act('goto', { url: 'https://example.com' }, { signal: controller.signal });
        await vi.waitFor(() => expect(requestSignal).toBeDefined());
        controller.abort();
        await expect(pending).rejects.toThrow(/aborted/i);
        expect(requestSignal?.aborted).toBe(true);
        await svc.destroy();
    });

    it('act: sidecar error field surfaces', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => jsonResponse({ error: 'selector not found' }, 500)),
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.act('extract_text_selector', { selector: '#x' })).rejects.toThrow(
            /selector not found/,
        );
        await svc.destroy();
    });

    it('act: throws when no sidecar configured', async () => {
        const svc = new BrowserUseService({ events: fakeBus(), getConfig: () => ({}) });
        await expect(svc.act('click_selector', { selector: '#buy' })).rejects.toThrow(
            /not configured/,
        );
        await svc.destroy();
    });
    it('aborts an in-flight browser sidecar task when the Assistant turn is stopped', async () => {
        const controller = new AbortController();
        let requestSignal: AbortSignal | undefined;
        vi.stubGlobal(
            'fetch',
            vi.fn((_url: string, init?: RequestInit) => {
                requestSignal = init?.signal as AbortSignal;
                return new Promise((_resolve, reject) => {
                    requestSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
                });
            }) as unknown as typeof fetch,
        );
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        const pending = svc.execute('open https://example.com', { signal: controller.signal });
        controller.abort();
        await expect(pending).rejects.toThrow(/aborted/i);
        expect(requestSignal?.aborted).toBe(true);
        await svc.destroy();
    });

    it('keeps Assistant cancellation active while reading the sidecar response body', async () => {
        const controller = new AbortController();
        let requestSignal: AbortSignal | undefined;
        let markBodyStarted!: () => void;
        const bodyStarted = new Promise<void>(resolve => { markBodyStarted = resolve; });
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({
            ok: true,
            status: 200,
            text: () => {
                requestSignal = init?.signal as AbortSignal;
                markBodyStarted();
                return new Promise<string>((_resolve, reject) => {
                    requestSignal?.addEventListener(
                        'abort',
                        () => reject(new DOMException('aborted', 'AbortError')),
                        { once: true },
                    );
                });
            },
        } as unknown as Response));
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });

        const pending = svc.execute('open https://example.com', { signal: controller.signal });
        await bodyStarted;
        controller.abort();

        await expect(pending).rejects.toThrow(/aborted/i);
        expect(requestSignal?.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });


    it('health checks the sidecar root when config contains the legacy /execute endpoint', async () => {
        const fetchMock = vi.fn(async (url: string) => {
            expect(url).toBe('http://localhost:3100/health');
            return jsonResponse({ ok: true });
        });
        vi.stubGlobal('fetch', fetchMock);
        const svc = new BrowserUseService({
            events: fakeBus(),
            getConfig: () => ({ sidecarUrl: 'http://localhost:3100/execute' }),
        });
        await expect(svc.health()).resolves.toMatchObject({ ok: true, via: 'sidecar', detail: 'ready' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await svc.destroy();
    });

});
