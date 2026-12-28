import { chromium } from '@playwright/test';

const target = 'https://egilyad.github.io/ai-os-new/demo.html';
const browser = await chromium.launch({ headless: true });

async function verifyPage(page, label) {
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('requestfailed', (request) => {
        failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'failed'}`);
    });

    const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    if (!response?.ok()) throw new Error(`${label}: HTTP ${response?.status() ?? 'no response'}`);
    try {
        await page.locator('.demo-shell').waitFor({ state: 'visible', timeout: 30_000 });
    } catch (error) {
        const diagnostics = await page.evaluate(() => ({
            title: document.title,
            url: location.href,
            rootText: document.querySelector('#root')?.textContent?.slice(0, 1000) ?? null,
            rootHtml: document.querySelector('#root')?.innerHTML?.slice(0, 1600) ?? null,
        }));
        throw new Error(`${label}: Demo shell did not render. Browser diagnostics: ${JSON.stringify({
            ...diagnostics,
            pageErrors,
            consoleErrors,
            failedRequests,
            waitError: error instanceof Error ? error.message : String(error),
        })}`);
    }
    await page.getByRole('heading', { name: /Explore the whole/i }).waitFor();
    const workspaceCards = await page.locator('.demo-workspace-card').count();
    if (workspaceCards !== 6) throw new Error(`${label}: expected 6 workspace cards, received ${workspaceCards}`);

    if (label === 'mobile') {
        await page.locator('.demo-mobile-menu').click();
        await page.locator('.demo-sidebar.is-open').waitFor({ state: 'visible' });
        await page.locator('.demo-workspace-link').filter({ hasText: 'Cognitive Lab' }).click();
    } else {
        await page.locator('.demo-workspace-card').filter({ hasText: 'Cognitive Lab' }).click();
    }
    await page.getByRole('heading', { name: 'Cognitive Lab' }).waitFor();
    await page.getByRole('tablist', { name: 'Workspace sections' }).waitFor();
    if (pageErrors.length || consoleErrors.length || failedRequests.length) {
        throw new Error(`${label}: browser errors ${JSON.stringify({ pageErrors, consoleErrors, failedRequests })}`);
    }
    console.log(`${label} public Demo passed: six workspaces rendered and navigation works.`);
}

try {
    let lastError;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
        const page = await browser.newPage();
        try {
            await verifyPage(page, 'desktop');
            lastError = undefined;
            break;
        } catch (error) {
            lastError = error;
            console.error(`Desktop check attempt ${attempt}/5 failed:`, error);
            if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 10_000));
        } finally {
            await page.close();
        }
    }
    if (lastError) throw lastError;

    const mobile = await browser.newPage({
        viewport: { width: 412, height: 915 },
        deviceScaleFactor: 2.625,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-N986B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    });
    try {
        await verifyPage(mobile, 'mobile');
        await mobile.screenshot({ path: '/tmp/public-demo-mobile.png', fullPage: true });
    } finally {
        await mobile.close();
    }
} finally {
    await browser.close();
}
