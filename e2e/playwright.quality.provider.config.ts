import { defineConfig, devices } from '@playwright/test';
import { APP_URLS } from './support/env';

// Provider quality gate (PR1: axe + viewport sweep; Lighthouse runs via
// lhci against `next start`, not through this config).
const reuseExistingServer = !process.env.CI;

export default defineConfig({
  testDir: './tests',
  testMatch: /quality-provider\.spec\.ts/,

  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,

  timeout: 120_000,
  expect: { timeout: 15_000 },

  reporter: process.env.CI
    ? [['list'], ['html', { outputFolder: 'playwright-report-provider', open: 'never' }]]
    : [['list']],

  use: {
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], browserName: 'chromium' },
    },
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],

  webServer: [
    {
      command: 'pnpm --filter @urban-assist/provider start',
      url: APP_URLS.provider,
      reuseExistingServer,
      timeout: 180_000,
    },
  ],
});
