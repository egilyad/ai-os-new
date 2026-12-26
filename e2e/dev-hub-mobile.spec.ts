import { expect, test } from '@playwright/test';

const PAGES = [
  '/ai-os-new/website/dev-hub/',
  '/ai-os-new/website/dev-hub/search.html',
  '/ai-os-new/website/dev-hub/component-registry.html',
  '/ai-os-new/website/dev-hub/component-status.html',
  '/ai-os-new/website/dev-hub/records/',
  '/ai-os-new/website/dev-hub/initiatives.html',
];

const VIEWPORTS = [
  { width: 360, height: 800, label: 'small phone' },
  { width: 390, height: 844, label: 'phone' },
  { width: 412, height: 915, label: 'large phone' },
  { width: 1280, height: 900, label: 'desktop baseline' },
];

for (const pagePath of PAGES) {
  for (const viewport of VIEWPORTS) {
    test(`${pagePath} has no horizontal page overflow at ${viewport.width}px (${viewport.label})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const response = await page.goto(pagePath, { waitUntil: 'domcontentloaded' });
      expect(response, `${pagePath}: navigation returned no response`).not.toBeNull();
      expect(response?.ok(), `${pagePath}: HTTP ${response?.status()}`).toBeTruthy();
      await expect(page.locator('body')).toBeVisible();

      const dimensions = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        document: Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ),
      }));

      expect(
        dimensions.document,
        `${pagePath} overflows: document=${dimensions.document}px, viewport=${dimensions.viewport}px`,
      ).toBeLessThanOrEqual(dimensions.viewport + 1);
    });
  }
}

test('mobile Dev Hub form controls have usable touch height', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });

  for (const pagePath of PAGES) {
    const response = await page.goto(pagePath, { waitUntil: 'domcontentloaded' });
      expect(response, `${pagePath}: navigation returned no response`).not.toBeNull();
      expect(response?.ok(), `${pagePath}: HTTP ${response?.status()}`).toBeTruthy();
    const controls = page.locator('button:visible, input:visible, select:visible, textarea:visible');
    const count = await controls.count();

    for (let index = 0; index < count; index += 1) {
      const control = controls.nth(index);
      const box = await control.boundingBox();
      if (!box) continue;

      expect(
        box.height,
        `${pagePath}: visible control ${index} is only ${box.height.toFixed(1)}px high`,
      ).toBeGreaterThanOrEqual(40);
    }
  }
});
