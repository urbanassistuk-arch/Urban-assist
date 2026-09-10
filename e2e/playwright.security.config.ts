import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { APP_URLS } from './support/env';

// Attack harness: the repeatable version of "attack your own app"
// (tests/security.e2e.spec.ts). Same local-stack + production-build setup as
// the main config, but running ONLY the security probes.
//
// `pnpm attack` targets the local stack. Point CUSTOMER_URL / PROVIDER_URL /
// ADMIN_URL at a preview deployment to probe it instead — the web servers are
// then reused rather than booted, and the Supabase-backed probes (3, 7) skip
// without local keys.
const remoteTarget = Boolean(
  process.env.CUSTOMER_URL ?? process.env.PROVIDER_URL ?? process.env.ADMIN_URL,
);
const reuseExistingServer = remoteTarget || !process.env.CI;

// Probes 1, 5 and 6 fire real login and TOTP attempts and would lock a live
// admin out for 15 minutes: only localhost and Vercel previews are targets
// unless the operator explicitly opts in.
for (const u of Object.values(APP_URLS)) {
  const host = new URL(u).hostname;
  const ok = host === '127.0.0.1' || host === 'localhost' || host.endsWith('.vercel.app');
  if (!ok && process.env.ATTACK_ALLOW_HOST !== host) {
    throw new Error(`[attack] Refusing to probe ${host}. Set ATTACK_ALLOW_HOST=${host} to override.`);
  }
}

export default defineConfig({
  testDir: './tests',
  testMatch: /security\.e2e\.spec\.ts/,
  globalSetup: './global-setup.ts',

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
