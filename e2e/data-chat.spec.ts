import { test, expect } from '@playwright/test';
import { boot, dismissWizard, idbPut, stubGemini, GEMINI_STUB_MODEL } from './helpers';

// Chat data-flow: send via stubbed free-tier Gemini GenerateContent API (SSE or JSON,
// inspected from the request body), verify the reply renders, and verify
// history survives reload (covers the persist path fixed alongside the
// version-guard defect).
// Chat auto-selects the first `active` key; `OpenRouter` falls back to
// `openai/gpt-4o` without discovery.

test.describe('AI-OS Data Chat', () => {
    // Boot + reload + reboot per test can exceed the 180s suite default.
    test.describe.configure({ timeout: 600000 });

    test.beforeEach(async ({ page }) => {
        await boot(page);
    });

    test('chat send via mocked provider persists history', async ({ page }) => {
        await idbPut(page, 'apiKeys', {
            id: 'e2e-or-chat',
            provider: 'Gemini',
            key: 'sk-or-e2e-test-key-003',
            label: 'e2e-chat-key',
            status: 'active',
            availableModels: [GEMINI_STUB_MODEL],
            // Required by ApiKeySchema — rows without stats are quarantined
            // by the startup integrity scan and invisible to services.
            stats: {
                successCount: 0,
                errorCount: 0,
                totalTokens: 0,
                avgLatency: 0,
                minLatency: 0,
                maxLatency: 0,
            },
            createdAt: Date.now(),
        });
        const geminiTrace = await stubGemini(page);
        const geminiNetwork: Array<{ url: string; status?: number; error?: string }> = [];
        const geminiConsoleErrors: string[] = [];
        page.on('response', (response) => {
            if (response.url().includes('/proxy/gemini/')) {
                geminiNetwork.push({ url: response.url(), status: response.status() });
            }
        });
        page.on('requestfailed', (request) => {
            if (request.url().includes('/proxy/gemini/')) {
                geminiNetwork.push({
                    url: request.url(),
                    error: request.failure()?.errorText ?? 'unknown request failure',
                });
            }
        });
        page.on('console', (message) => {
            if (message.type() === 'error' && /gemini|proxy/i.test(message.text())) {
                geminiConsoleErrors.push(message.text());
            }
        });

        await page.reload();
        await boot(page);
        await page.goto('/chat');
        await dismissWizard(page);

        // Textarea is enabled only when a key is auto-selected.
        const box = page.getByPlaceholder('Type a message...');
        await expect(box).toBeEnabled({ timeout: 30000 });
        await box.fill('e2e ping 42');
        await page.getByRole('button', { name: 'Send', exact: true }).click();

        // Either transport marker proves the mocked provider reply rendered
        // (SSE-PATH-42 via streaming, JSON-PATH-42 via plain JSON).
        // 240s: slow runners cold-start Vite preview + first chat round-trip.
        try {
            await expect(page.getByText(/-PATH-42/).first()).toBeVisible({ timeout: 240000 });
        } catch (error) {
            console.error(
                '[E2E Gemini diagnostics]',
                JSON.stringify({ stubTrace: geminiTrace, network: geminiNetwork, consoleErrors: geminiConsoleErrors }, null, 2),
            );
            throw error;
        }
        expect(geminiTrace.generation.length, 'Gemini generation route should be hit').toBeGreaterThan(0);

        await page.reload();
        await boot(page);
        await page.goto('/chat');
        await dismissWizard(page);
        await expect(page.getByText('e2e ping 42').first()).toBeVisible({
            timeout: 30000,
        });
    });
});
