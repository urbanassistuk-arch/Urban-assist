import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { APP_URLS } from './support/env';

// Customer-only quality gate (PR1: axe + viewport sweep; Lighthouse runs via
// lhci against `next start`, not through this config).
// Deliberately NOT reusing e2e/playwright.config.ts: that boots three
// webServers (customer, provider, admin) plus a globalSetup that bootstraps an
// admin user. A customer-only job would pay for three builds or fail on the
// missing provider/admin builds. One webServer, no globalSetup.
const reuseExistingServer = !process.env.CI;

export default defineConfig({
  testDir: './tests',
  testMatch: /quality\.spec\.ts/,

  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,

  timeout: 120_000,
  expect: { timeout: 15_000 },

  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],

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
      // The iPhone descriptor defaults to webkit; CI installs chromium only, so
      // every mobile test died at launch. Keep the iPhone UA/viewport/touch and
      // run it in chromium — the UA is what the home route sniffs, not the engine.
      use: { ...devices['iPhone 13'], browserName: 'chromium' },
    },
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'tablet',
      // Tailwind's md: breakpoint is 768 — exactly the seam nobody tests.
      // iPad Mini is 768×1024; run in chromium like the mobile project (CI
      // installs chromium only).
      use: { ...devices['iPad Mini'], browserName: 'chromium' },
    },
  ],

  webServer: [
    {
      command: 'pnpm --filter @urban-assist/customer start',
      url: APP_URLS.customer,
      reuseExistingServer,
      timeout: 180_000,
    },
  ],
});
