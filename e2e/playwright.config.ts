import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { APP_URLS } from './support/env';

// End-to-end suites run against LOCAL production builds plus `supabase start`.
// Nothing here may ever point at the remote project: support/env.ts resolves
// Supabase through the same local-only guard the vitest db suites use, and the
// seed fixtures write exclusively to that local stack.
//
// Servers: playwright boots `next start` for all three apps (builds must exist
// first — next build needs Node 22 + NODE_OPTIONS=--max-old-space-size=6144).
// Locally an already-running dev/prod server is reused instead of restarted.
const reuseExistingServer = !process.env.CI;

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',

  // The specs share one seeded stack and one seeded provider; serial execution
  // is a correctness choice, not a speed compromise.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,

  timeout: 90_000,
  expect: { timeout: 15_000 },

  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],

  use: {
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],

  webServer: [
    {
      command: 'pnpm start',
      cwd: path.resolve('apps/customer'),
      url: APP_URLS.customer,
      reuseExistingServer,
      timeout: 120_000,
    },
    {
      command: 'pnpm start',
      cwd: path.resolve('apps/provider'),
      url: APP_URLS.provider,
      reuseExistingServer,
      timeout: 120_000,
    },
    {
      command: 'pnpm start',
      cwd: path.resolve('apps/admin'),
      url: APP_URLS.admin,
      reuseExistingServer,
      timeout: 120_000,
    },
  ],
});
