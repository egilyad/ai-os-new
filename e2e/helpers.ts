import { expect, type Page, type Route } from '@playwright/test';

// Shared e2e helpers: boot gate, IndexedDB seeding, OpenRouter stubs.
// NOTE: this file must not match *.spec.ts, otherwise Playwright runs it.

// Dexie DB `super_agents_os_v4` (see src/kernel/services/dexie-schema.ts).
const DB_NAME = 'super_agents_os_v4';

export const STUB_MODEL = 'openai/gpt-4o';
export const STUB_REPLY = 'E2E-STUB-REPLY-42';

/** Full cold-boot gate: dashboard heading means hydration is complete. */
export async function boot(page: Page) {
    const heading = page.getByRole('heading', { name: /mission control/i });
    // Cold boot on shared GH runners exceeds 60s (38MB bundle, Dexie
    // migrations + seed). Gate every test on the dashboard heading so
    // the app is fully hydrated before any test-specific assertion.
    for (let attempt = 0; attempt < 2; attempt++) {
        await page.goto('/');
        try {
            await expect(heading).toBeVisible({ timeout: 120000 });
            break;
        } catch (e) {
            if (attempt === 1) throw e;
            // Empty-document / server-not-ready hiccup: retry once from a
            // fresh navigation before declaring the boot failed.
        }
    }
    await dismissWizard(page);
}

/**
 * Close the onboarding wizard if open. Matched by its exact button text
 * WITHOUT a dialog scope: the wizard backdrop has no role=dialog, so a
 * scoped lookup never finds it while its overlay keeps covering the page
 * (every click then dies with "intercepts pointer events"). The phrase is
 * unique to the wizard, so an unscoped match is safe.
 */
export async function dismissWizard(page: Page) {
    for (let i = 0; i < 3; i++) {
        const skip = page.getByRole('button', { name: /onboarding skip/i });
        let visible = false;
        try {
            visible = await skip.first().isVisible({ timeout: 3000 });
        } catch {
            return;
        }
        if (!visible) return;
        try {
            await skip.first().click({ timeout: 10000 });
        } catch {
            /* animation race — re-check below */
        }
        try {
            await skip.waitFor({ state: 'hidden', timeout: 10000 });
            return;
        } catch {
            /* still open — retry */
        }
    }
}

/** Legacy best-effort overlay dismiss (kept for compatibility). */
export async function dismissOverlay(page: Page) {
    await dismissWizard(page);
}

/**
 * Raw IndexedDB put into the app's Dexie database (no app code involved).
 *
 * Done from a sidecar page (same origin, static asset, no SPA) instead of
 * the app page: right after boot the SPA commits same-document history
 * navigations (router settling), and `page.evaluate` on the app page
 * chronically loses that race on CI ("execution context was destroyed").
 * The sidecar document never navigates, so its context is stable.
 */
export async function idbPut(
    page: Page,
    store: 'apiKeys' | 'sessions' | 'debateSessions',
    row: Record<string, unknown>,
): Promise<number> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
        const sidecar = await page.context().newPage();
        try {
            await sidecar.goto('/favicon.svg');
            return await sidecar.evaluate(
                ({ dbName, store, row }) =>
                    new Promise<number>((resolve, reject) => {
                        const req = indexedDB.open(dbName);
                        req.onerror = () => reject(req.error);
                        req.onsuccess = () => {
                            const db = req.result;
                            if (!db.objectStoreNames.contains(store)) {
                                reject(new Error(`store ${store} missing`));
                                return;
                            }
                            try {
                                const tx = db.transaction(store, 'readwrite');
                                const os = tx.objectStore(store);
                                os.put(row as never);
                                // Count inside the SAME transaction: issuing a
                                // request in oncomplete throws (inactive tx)
                                // and leaves the promise hanging forever.
                                const countReq = os.count();
                                let count = 0;
                                countReq.onsuccess = () => {
                                    count = countReq.result as number;
                                };
                                countReq.onerror = () => reject(countReq.error);
                                // Do not close the sidecar or reload the app until
                                // the write transaction has actually committed.
                                tx.oncomplete = () => {
                                    db.close();
                                    resolve(count);
                                };
                                tx.onerror = () => reject(tx.error);
                                tx.onabort = () => reject(tx.error);
                            } catch (e) {
                                reject(e);
                            }
                        };
                    }),
                { dbName: DB_NAME, store, row },
            );
        } catch (e) {
            lastError = e;
        } finally {
            await sidecar.close().catch(() => {});
        }
    }
    throw lastError;
}

/**
 * Read one row of a Dexie store by its primary key from a sidecar page.
 * Used when the app stores a whole collection under one KV id (e.g. the
 * scheduler keeps every schedule under `keyValue:schedules`).
 */
export async function idbGet<T>(page: Page, store: string, key: string): Promise<T | undefined> {
    const sidecar = await page.context().newPage();
    try {
        await sidecar.goto('/favicon.svg');
        const row = await sidecar.evaluate(
            ({ dbName, store, key }) =>
                new Promise<{ value?: T } | undefined>((resolve, reject) => {
                    const req = indexedDB.open(dbName);
                    req.onerror = () => reject(req.error);
                    req.onsuccess = () => {
                        const db = req.result;
                        if (!db.objectStoreNames.contains(store)) {
                            reject(new Error(`store ${store} missing`));
                            return;
                        }
                        const tx = db.transaction(store, 'readonly');
                        const get = tx.objectStore(store).get(key);
                        get.onsuccess = () =>
                            resolve(get.result as { value?: T } | undefined);
                        get.onerror = () => reject(get.error);
                    };
                }),
            { dbName: DB_NAME, store, key },
        ) as { value?: T } | undefined;
        return row?.value;
    } finally {
        await sidecar.close().catch(() => {});
    }
}

function stubModels(route: Route) {
    return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [{ id: STUB_MODEL }] }),
    });
}

/**
 * Read every row of a Dexie store from a sidecar page (see `idbPut` for why
 * the sidecar). Used to prove that a write really landed in the app's own
 * storage, not just in the reply text.
 */
export async function idbAll<T>(page: Page, store: string): Promise<T[]> {
    const sidecar = await page.context().newPage();
    try {
        await sidecar.goto('/favicon.svg');
        return await sidecar.evaluate(
            ({ dbName, store }) =>
                new Promise<T[]>((resolve, reject) => {
                    const req = indexedDB.open(dbName);
                    req.onerror = () => reject(req.error);
                    req.onsuccess = () => {
                        const db = req.result;
                        if (!db.objectStoreNames.contains(store)) {
                            reject(new Error(`store ${store} missing`));
                            return;
                        }
                        const tx = db.transaction(store, 'readonly');
                        const all = tx.objectStore(store).getAll();
                        all.onsuccess = () => resolve(all.result as T[]);
                        all.onerror = () => reject(all.error);
                    };
                }),
            { dbName: DB_NAME, store },
        ) as Promise<T[]>;
    } finally {
        await sidecar.close().catch(() => {});
    }
}

async function stubCompletions(route: Route) {
    const body = route.request().postDataJSON() as { stream?: boolean } | null;
    if (body?.stream) {
        // Minimal single-event SSE: one delta chunk, then DONE. (A second
        // content-bearing event before DONE confused the app's accumulator
        // handling in e2e and produced empty replies.)
        const sse = [
            `data: {"choices":[{"delta":{"content":"SSE-PATH-42"}}]}`,
            '',
            'data: [DONE]',
            '',
            '',
        ].join('\n');
        return route.fulfill({
            status: 200,
            contentType: 'text/event-stream',
            body: sse,
        });
    }
    return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
            id: 'chatcmpl-e2e',
            choices: [
                {
                    index: 0,
                    message: { role: 'assistant', content: 'JSON-PATH-42' },
                    finish_reason: 'stop',
                },
            ],
            usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
        }),
    });
}

/**
 * Stub the same-origin /proxy/openrouter/* layer (see OpenRouterAdapter:
 * baseURL `/proxy/openrouter/api/v1`). No egress, no real keys needed.
 */
export async function stubOpenRouter(page: Page) {
    await page.route('**/proxy/openrouter/api/v1/models', (r) => stubModels(r));
    await page.route('**/proxy/openrouter/api/v1/chat/completions', (r) => stubCompletions(r));
}

/**
 * Stub Gemini's free-tier GenerateContent API. This keeps E2E chat traffic
 * inside the same provider allowlist as production; no external request or key
 * is used. The model-list probe is also stubbed because Gemini validates keys
 * asynchronously before the first generation request.
 */
export const GEMINI_STUB_MODEL = 'gemini-3.8-flash';

export async function stubGemini(page: Page) {
    const trace: {
        modelList: Array<{ url: string; method: string; status: number }>;
        generation: Array<{
            url: string;
            method: string;
            transport: 'sse' | 'json';
            model: string;
            status: number;
        }>;
    } = { modelList: [], generation: [] };

    await page.route('**/proxy/gemini/v1beta/models', async (route) => {
        const request = route.request();
        const response = await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                models: [
                    {
                        name: `models/${GEMINI_STUB_MODEL}`,
                        supportedGenerationMethods: ['generateContent', 'streamGenerateContent'],
                    },
                ],
            }),
        });
        trace.modelList.push({
            url: request.url(),
            method: request.method(),
            status: response.status(),
        });
    });

    await page.route('**/proxy/gemini/v1beta/models/**', async (route) => {
        const request = route.request();
        const url = request.url();
        const isStream = url.includes(':streamGenerateContent');
        const model = url.match(/\\/models\\/([^/:?]+)/)?.[1] ?? 'unknown';
        const reply = 'GEMINI-PATH-42';
        const response = isStream
            ? await route.fulfill({
                  status: 200,
                  contentType: 'text/event-stream',
                  body: [
                      `data: ${JSON.stringify({
                          candidates: [
                              {
                                  content: { parts: [{ text: reply }] },
                                  finishReason: 'STOP',
                              },
                          ],
                      })}`,
                      '',
                      '',
                  ].join('\n'),
              })
            : await route.fulfill({
                  status: 200,
                  contentType: 'application/json',
                  body: JSON.stringify({
                      candidates: [
                          {
                              content: { parts: [{ text: reply }] },
                              finishReason: 'STOP',
                          },
                      ],
                      usageMetadata: {
                          promptTokenCount: 5,
                          candidatesTokenCount: 3,
                          totalTokenCount: 8,
                      },
                  }),
              });

        trace.generation.push({
            url,
            method: request.method(),
            transport: isStream ? 'sse' : 'json',
            model: decodeURIComponent(model),
            status: response.status(),
        });
    });

    return trace;
}

/**
 * A two-turn model: the first streamed answer calls one tool, the second
 * answers in plain text. This is the shortest honest proof that a streamed
 * tool call survives the adapter and that the agent actually acted.
 */
export async function stubOpenRouterToolCall(
    page: Page,
    opts: { tool: string; args: Record<string, unknown>; reply: string },
) {
    await page.route('**/proxy/openrouter/api/v1/models', (r) => stubModels(r));
    let turns = 0;
    await page.route('**/proxy/openrouter/api/v1/chat/completions', (route) => {
        turns += 1;
        if (turns === 1) {
            const events = [
                `data: ${JSON.stringify({
                    choices: [
                        {
                            delta: {
                                tool_calls: [
                                    {
                                        index: 0,
                                        id: 'call_e2e_1',
                                        type: 'function',
                                        function: {
                                            name: opts.tool,
                                            arguments: JSON.stringify(opts.args),
                                        },
                                    },
                                ],
                            },
                        },
                    ],
                })}`,
                '',
                `data: ${JSON.stringify({ choices: [{ finish_reason: 'tool_calls' }] })}`,
                '',
                'data: [DONE]',
                '',
                '',
            ].join('\n');
            return route.fulfill({ status: 200, contentType: 'text/event-stream', body: events });
        }
        const events = [
            `data: ${JSON.stringify({ choices: [{ delta: { content: opts.reply } }] })}`,
            '',
            'data: [DONE]',
            '',
            '',
        ].join('\n');
        return route.fulfill({ status: 200, contentType: 'text/event-stream', body: events });
    });
}
