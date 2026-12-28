import { chromium } from '@playwright/test';

const target = 'https://egilyad.github.io/ai-os-new/demo.html';
const browser = await chromium.launch({ headless: true });

try {
    let lastError;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
        const page = await browser.newPage();
        const pageErrors = [];
        const consoleErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') consoleErrors.push(message.text());
        });

        try {
            const response = await page.goto(target, {
                waitUntil: 'domcontentloaded',
                timeout: 60_000,
            });
            if (!response?.ok()) {
                throw new Error(`Demo returned HTTP ${response?.status() ?? 'no response'}`);
            }

            await page.locator('.demo-shell').waitFor({ state: 'visible', timeout: 30_000 });
            await page.getByRole('heading', { name: /Explore the whole/i }).waitFor();
            const workspaceCards = await page.locator('.demo-workspace-card').count();
            if (workspaceCards !== 6) {
                throw new Error(`Expected 6 workspace cards, received ${workspaceCards}`);
            }

            // Target the workspace card, not the sidebar link with the same label.
            await page.locator('.demo-workspace-card').filter({
                hasText: 'Cognitive Lab',
            }).click();
            await page.getByRole('heading', { name: 'Cognitive Lab' }).waitFor();
            await page.getByRole('tablist', { name: 'Workspace sections' }).waitFor();

            if (pageErrors.length || consoleErrors.length) {
                throw new Error(
                    `Browser errors: ${JSON.stringify({ pageErrors, consoleErrors })}`,
                );
            }

            console.log(
                `Public Demo passed: ${target}; six workspaces rendered; workspace navigation works.`,
            );
            lastError = undefined;
            break;
        } catch (error) {
            lastError = error;
            console.error(`Public Demo check attempt ${attempt}/5 failed:`, error);
            if (attempt < 5) {
                await new Promise((resolve) => setTimeout(resolve, 10_000));
            }
        } finally {
            await page.close();
        }
    }

    if (lastError) throw lastError;
} finally {
    await browser.close();
}
