import { chromium } from '@playwright/test';

// Run against a production preview, not the Vite dev server.
// Example: npm run preview -- --host 127.0.0.1
// Then: node scripts/measure-admin-load.mjs http://127.0.0.1:4173/
const target = process.argv[2];
if (!target) {
    console.error('Usage: node scripts/measure-admin-load.mjs <admin URL>');
    process.exit(1);
}
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.stack || error.message));
page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
page.on('requestfailed', request => errors.push('request failed: ' + request.url() + ' ' + request.failure()?.errorText));
page.on('response', response => { if (response.status() >= 400) errors.push('HTTP ' + response.status() + ' ' + response.url()); });

async function measure(label) {
    errors.length = 0;
    const response = await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (!response?.ok()) throw new Error('Admin document HTTP ' + response?.status());
    try {
        await page.locator('.sa-workspace-hub').waitFor({ state: 'visible', timeout: 60000 });
    } catch (error) {
        console.error(JSON.stringify({ label, url: page.url(), title: await page.title(),
            body: (await page.locator('body').innerText().catch(() => '')).slice(0, 3000),
            errors: [...errors] }));
        throw error;
    }
    const result = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource')
            .filter(r => /[.](js|css)([?]|$)/.test(r.name));
        const heap = performance.memory;
        return {
            navigationMs: nav?.duration,
            domContentLoadedMs: nav?.domContentLoadedEventEnd,
            hubReadyMs: performance.now(),
            jsCssRequests: resources.length,
            transferBytes: resources.reduce((s, r) => s + r.transferSize, 0),
            decodedBytes: resources.reduce((s, r) => s + r.decodedBodySize, 0),
            heapBytes: heap?.usedJSHeapSize ?? null,
            serviceWorkerControlled: Boolean(navigator.serviceWorker?.controller),
            largest: resources.map(r => ({ url: r.name, decodedBytes: r.decodedBodySize, transferBytes: r.transferSize }))
                .sort((a, b) => b.decodedBytes - a.decodedBytes).slice(0, 10),
        };
    });
    console.log(JSON.stringify({ label, ...result, pageErrors: [...errors] }));
}
try {
    await measure('fresh-browser-context');
    await measure('same-context-repeat');
} finally {
    await browser.close();
}
