import { defineConfig } from '@playwright/test';

const baseURL = process.env.DEV_HUB_BASE_URL ?? 'https://egilyad.github.io/ai-os-new';

export default defineConfig({
  testDir: '.',
  testMatch: 'dev-hub-mobile.spec.ts',
  timeout: 45000,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    ignoreHTTPSErrors: false,
  },
});
