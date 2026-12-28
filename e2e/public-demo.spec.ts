import { expect, test } from '@playwright/test';

test.describe('Public Web Demo', () => {
    test('renders the explorer and opens a workspace without runtime services', async ({ page }) => {
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];

        page.on('pageerror', (error) => pageErrors.push(error.message));
        page.on('console', (message) => {
            if (message.type() === 'error') consoleErrors.push(message.text());
        });

        await page.goto('/demo.html');
        await expect(page.locator('.demo-shell')).toBeVisible();
        await expect(page.getByRole('heading', { name: /Explore the whole/i })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Six connected workspaces' })).toBeVisible();
        await expect(page.locator('.demo-workspace-card')).toHaveCount(6);

        await page.getByRole('navigation', { name: 'Workspaces' })
            .getByRole('button', { name: /Cognitive Lab/i })
            .click();
        await expect(page.getByRole('heading', { name: 'Cognitive Lab' })).toBeVisible();
        await expect(page.getByRole('tablist', { name: 'Workspace sections' })).toBeVisible();

        expect(pageErrors, 'uncaught browser exceptions').toEqual([]);
        expect(consoleErrors, 'browser console errors').toEqual([]);
    });
});
