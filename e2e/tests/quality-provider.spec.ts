import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP } from '../support/env';
import {
  createOfferedBooking,
  createAssignedBooking,
  deleteBooking,
  ensureProviderDocuments,
  serviceClient,
  type CreatedBooking,
} from '../support/fixtures';
import { loadAllowlist, gotoRoute, checkRoute } from '../support/quality-checks';

try {
  mkdirSync('e2e/.auth', { recursive: true });
} catch {}

const PUBLIC_ROUTES = ['/login'];

async function signInAsSeededProvider(page: import('@playwright/test').Page) {
  const admin = serviceClient();
  await ensureProviderDocuments(admin);
  await gotoRoute(page, `${APP_URLS.provider}/login`);
  await page.waitForFunction(() => {
    const el = document.getElementById('phone');
    return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
  });
  await page.locator('#phone').fill(SEED.provider.phoneNational);
  await expect(page.getByRole('button', { name: /send code/i })).toBeEnabled();
  await page.getByRole('button', { name: /send code/i }).click();
  await page.locator('#otp').fill(TEST_OTP);
  await expect(page.getByRole('button', { name: 'Verify and continue' })).toBeEnabled();
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page).toHaveURL(new RegExp(`^${APP_URLS.provider}/?$`));
  await page.context().storageState({ path: 'e2e/.auth/provider.json' });
}

test.describe('quality — provider public routes', () => {
  const allowlist = loadAllowlist('quality-allowlist.provider.json');
  for (const route of PUBLIC_ROUTES) {
    test(`public ${route}`, async ({ page }) => {
      await checkRoute(page, APP_URLS.provider, route, allowlist, { reportOnlyTapTargets: true });
    });
  }
});

test.describe('quality — provider authenticated routes', () => {
  let admin: ReturnType<typeof serviceClient>;
  let offered: CreatedBooking;
  let assigned: CreatedBooking;

  test.beforeAll(async () => {
    admin = serviceClient();
    await ensureProviderDocuments(admin);
    offered = await createOfferedBooking(admin);
    assigned = await createAssignedBooking(admin);
  });

  test.afterAll(async () => {
    if (offered?.bookingId) await deleteBooking(admin, offered.bookingId);
    if (assigned?.bookingId) await deleteBooking(admin, assigned.bookingId);
    await admin.auth.signOut().catch(() => {});
  });

  const allowlist = loadAllowlist('quality-allowlist.provider.json');

  test('matrix after one inline OTP login', async ({ page }) => {
    await signInAsSeededProvider(page);

    const routes = [
      '/',
      '/offers',
      `/offers/${offered.offerId}`,
      '/jobs',
      `/jobs/${assigned.bookingId}`,
      '/schedule',
      '/earnings',
      '/services',
      '/account',
      '/notifications',
      '/settings',
    ];

    for (const route of routes) {
      await test.step(`auth ${route}`, async () => {
        await checkRoute(page, APP_URLS.provider, route, allowlist, { reportOnlyTapTargets: true });
      });
    }
  });
});

test.describe('quality — focus after client navigation (assertion 5)', () => {
  test('focus moves to #main-content', async ({ page }) => {
    await signInAsSeededProvider(page);
    // Start on /schedule, not /: the home route mounts the offer takeover (a
    // modal <dialog> that traps focus) whenever a pending offer exists, and
    // whether one exists depends on test order and on the decline PATCH
    // succeeding. /schedule → /earnings has no dialog on either side.
    await gotoRoute(page, `${APP_URLS.provider}/schedule`);
    const earningsLink = page.getByRole('link', { name: 'Earnings' }).filter({ visible: true });
    await Promise.all([page.waitForURL(/\/earnings\/?$/), earningsLink.click()]);
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id), { timeout: 15_000 }).toBe('main-content');
  });
});
