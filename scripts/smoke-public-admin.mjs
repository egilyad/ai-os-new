import { chromium } from '@playwright/test';

const target = 'https://egilyad.github.io/ai-os-new/';
const browser = await chromium.launch({ headless: true });

try {
    const page = await browser.newPage();
    const pageErrors = [];
    const dashboardChunkResponses = [];
    const dashboardChunkFailures = [];

    page.on('pageerror', (error) => pageErrors.push(error.message));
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

    await page.locator('.sa-workspace-hub').waitFor({ state: 'visible', timeout: 60_000 });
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

    console.log(
        `Public admin smoke passed: DashboardPanel loaded under Service Worker control (${controlledDashboardResponse.status}), six workspaces rendered.`,
    );
} finally {
    await browser.close();
}
