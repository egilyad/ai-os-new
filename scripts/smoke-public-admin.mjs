import { chromium } from '@playwright/test';

const target = 'https://egilyad.github.io/ai-os-new/';
const browser = await chromium.launch({ headless: true });

try {
    const page = await browser.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const dashboardChunkResponses = [];
    const dashboardChunkFailures = [];

    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('requestfailed', (request) => {
        failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'failed'}`);
    });
    page.on('response', (response) => {
        if (/\/assets\/DashboardPanel-[^/]+\.js(?:\?|$)/.test(response.url())) {
            dashboardChunkResponses.push({
                status: response.status(),
                fromServiceWorker: response.fromServiceWorker(),
                url: response.url(),
            });
        }
    });
    page.on('requestfailed', (request) => {
        if (/DashboardPanel-[^/]+\.js/.test(request.url())) {
            dashboardChunkFailures.push(
                `${request.url()}: ${request.failure()?.errorText ?? 'failed'}`,
            );
        }
    });

    const response = await page.goto(target, {
        waitUntil: 'domcontentloaded',
        timeout: 60_000,
    });
    if (!response?.ok()) {
        throw new Error(`Admin shell returned HTTP ${response?.status() ?? 'no response'}`);
    }

    try {
        await page.locator('.sa-workspace-hub').waitFor({ state: 'visible', timeout: 60_000 });
    } catch (error) {
        const diagnostics = await page.evaluate(() => ({
            url: location.href,
            title: document.title,
            rootText: document.querySelector('#root')?.textContent?.slice(0, 2000) ?? null,
            rootHtml: document.querySelector('#root')?.innerHTML?.slice(0, 5000) ?? null,
            scripts: [...document.scripts].map((script) => script.src || '[inline]'),
            serviceWorkerController: Boolean(navigator.serviceWorker?.controller),
        })).catch((diagnosticError) => ({ evaluateError: String(diagnosticError) }));
        throw new Error(`Admin hub did not render. Diagnostics: ${JSON.stringify({
            pageErrors, consoleErrors, failedRequests, dashboardChunkResponses, dashboardChunkFailures, diagnostics,
            waitError: String(error),
        })}`);
    }
    const cards = await page.locator('.sa-workspace-card').count();
    if (cards !== 6) throw new Error(`Expected six dashboard workspaces, found ${cards}`);

    // Wait for the production worker to install, then reload under its control.
    await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) throw new Error('Service Worker API unavailable');
        await navigator.serviceWorker.ready;
    });
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForFunction(
        () => Boolean(navigator.serviceWorker.controller),
        null,
        { timeout: 30_000 },
    );
    await page.locator('.sa-workspace-hub').waitFor({ state: 'visible', timeout: 60_000 });

    const controlledDashboardResponse = dashboardChunkResponses.find(
        (item) => item.fromServiceWorker && item.status === 200,
    );
    if (!controlledDashboardResponse) {
        throw new Error(
            `DashboardPanel chunk was not served successfully through the scoped Service Worker: ${JSON.stringify(dashboardChunkResponses)}`,
        );
    }
    if (dashboardChunkFailures.length || pageErrors.length) {
        throw new Error(
            `Admin runtime errors: ${JSON.stringify({ dashboardChunkFailures, pageErrors })}`,
        );
    }

    // Demo shares the Admin worker's scope. Verify visiting it cannot poison the
    // cached Admin shell by replacing the index.html cache entry.
    const demoResponse = await page.goto('https://egilyad.github.io/ai-os-new/demo.html', {
        waitUntil: 'domcontentloaded',
        timeout: 60_000,
    });
    if (!demoResponse?.ok()) {
        throw new Error(`Public Demo returned HTTP ${demoResponse?.status() ?? 'no response'} under Service Worker control`);
    }
    await page.locator('.demo-shell').waitFor({ state: 'visible', timeout: 60_000 });
    const cachedAdminShell = await page.evaluate(async () => {
        const cache = await caches.open('superagents-shell-v3');
        const response = await cache.match('./index.html');
        return response ? response.text() : '';
    });
    if (!/assets\/main-[^"']+\.js/.test(cachedAdminShell) || /assets\/demo-[^"']+\.js/.test(cachedAdminShell)) {
        throw new Error('Visiting Demo replaced the cached Admin index.html shell');
    }

    // Return to Admin after visiting Demo and confirm its app shell still boots.
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.locator('.sa-workspace-hub').waitFor({ state: 'visible', timeout: 60_000 });

    // GitHub Pages serves 404.html for deep links. The HTTP status remains
    // 404, but the copied SPA shell must boot and BrowserRouter must render the route.
    for (const route of ['agents', 'debate', 'settings']) {
        const routeUrl = `https://egilyad.github.io/ai-os-new/${route}`;
        const directResponse = await page.goto(routeUrl, {
            waitUntil: 'domcontentloaded',
            timeout: 60_000,
        });
        if (!directResponse || ![200, 404].includes(directResponse.status())) {
            throw new Error(`Unexpected HTTP response for direct route /${route}: ${directResponse?.status()}`);
        }
        await page.waitForFunction(
            () => {
                const root = document.querySelector('#root');
                return Boolean(root?.children.length) && !root.textContent?.includes('Initializing system...');
            },
            null,
            { timeout: 60_000 },
        );
        if (await page.getByText('404 File not found', { exact: false }).count()) {
            throw new Error(`GitHub Pages 404 document did not boot the SPA for /${route}`);
        }
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 60_000 });
        await page.waitForFunction(
            () => {
                const root = document.querySelector('#root');
                return Boolean(root?.children.length) && !root.textContent?.includes('Initializing system...');
            },
            null,
            { timeout: 60_000 },
        );
        if (await page.getByText('404 File not found', { exact: false }).count()) {
            throw new Error(`Reload of /${route} fell back to the GitHub Pages error document`);
        }
    }

    if (pageErrors.length) {
        throw new Error(`Browser runtime errors during direct-route checks: ${JSON.stringify(pageErrors)}`);
    }

    console.log(
        `Public admin and direct-route smoke passed: DashboardPanel loaded under Service Worker control (${controlledDashboardResponse.status}), six workspaces rendered, and Demo navigation preserved the Admin cache.`,
    );
} finally {
    await browser.close();
}
