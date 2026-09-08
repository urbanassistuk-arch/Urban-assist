import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP } from '../support/env';
import {
  createOfferedBooking,
  createAssignedBooking,
  deleteBooking,
  ensureProviderDocuments,
  ensureProviderLocation,
  serviceClient,
  type CreatedBooking,
} from '../support/fixtures';
import { loadAllowlist, gotoRoute, checkRoute } from '../support/quality-checks';

try {
  mkdirSync('e2e/.auth', { recursive: true });
} catch {}

const PUBLIC_ROUTES = ['/login', '/offline'];

const AUTH_STATE = 'e2e/.auth/provider.json';
const AUTH_STATE_MAX_AGE_MS = 10 * 60_000;

async function signInAsSeededProvider(page: import('@playwright/test').Page) {
  const admin = serviceClient();
  await ensureProviderDocuments(admin);

  // OTP send is rate-limited (5 per 15 min per number). One run logs in from
  // three describes across two projects, plus retries — enough to hit the
  // limit and make `#otp` never appear. Reuse the cookies the first login
  // saved whenever they are fresh; fall through to a real login otherwise.
  try {
    if (existsSync(AUTH_STATE) && Date.now() - statSync(AUTH_STATE).mtimeMs < AUTH_STATE_MAX_AGE_MS) {
      const state = JSON.parse(readFileSync(AUTH_STATE, 'utf8')) as { cookies: Parameters<import('@playwright/test').BrowserContext['addCookies']>[0] };
      await page.context().addCookies(state.cookies);
      await gotoRoute(page, `${APP_URLS.provider}/`);
      if (new RegExp(`^${APP_URLS.provider}/?$`).test(page.url())) return;
      await page.context().clearCookies();
    }
  } catch {
    /* stale or unreadable state — log in for real */
  }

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
    await ensureProviderLocation(admin);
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
        if (route === `/offers/${offered.offerId}`) {
          await expect(page.getByText(/straight line/i)).toBeVisible();
          const mapsLink = page.getByRole('link', { name: 'Open in Maps' });
          await expect(mapsLink).toBeVisible();
          // The mobile project runs with an iPhone UA, so DirectionsLink swaps to Apple Maps.
          await expect(mapsLink).toHaveAttribute(
            'href',
            /^https:\/\/(www\.google\.com\/maps\/dir\/|maps\.apple\.com\/)/,
          );
        }
        if (route === `/jobs/${assigned.bookingId}`) {
          const directionsLink = page.getByRole('link', { name: 'Directions' });
          await expect(directionsLink).toBeVisible();
          await expect(directionsLink).toHaveAttribute(
            'href',
            /^https:\/\/(www\.google\.com\/maps\/dir\/|maps\.apple\.com\/)/,
          );
        }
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

test.describe('quality — home density', () => {
  test('home border count at mobile is <= 2', async ({ page }) => {
    const viewport = page.viewportSize();
    if (!viewport || viewport.width >= 768) {
      test.skip();
    }

    await signInAsSeededProvider(page);
    await gotoRoute(page, `${APP_URLS.provider}/`);

    const borderCount = await page.evaluate(() => {
      // The metric counts in-flow content containers. App chrome is excluded by
      // what it IS (fixed/sticky bars: the tab bar, the docked availability
      // bar) and by tag (header, form controls) — never by an element choosing
      // a landmark role to dodge the count.
      const EXCLUDED_TAGS = new Set(['HEADER', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT']);
      const allElements = Array.from(document.querySelectorAll('*'));
      let count = 0;
      for (const el of allElements) {
        if (EXCLUDED_TAGS.has(el.tagName)) continue;
        if (el.getAttribute('role') === 'switch') continue;
        const style = window.getComputedStyle(el);
        if (style.position === 'fixed' || style.position === 'sticky') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width >= 240) {
          const btWidth = parseFloat(style.borderTopWidth) || 0;
          const btStyle = style.borderTopStyle;
          if (btWidth >= 1 && btStyle === 'solid') {
            count++;
          }
        }
      }
      return count;
    });

    expect(borderCount).toBeLessThanOrEqual(2);
  });
});

test.describe('quality — reduced-motion swipe keyboard confirmation', () => {
  let admin: ReturnType<typeof serviceClient>;
  let assigned: CreatedBooking;

  test.beforeAll(async () => {
    admin = serviceClient();
    await ensureProviderDocuments(admin);
    await ensureProviderLocation(admin);
    assigned = await createAssignedBooking(admin);
  });

  test.afterAll(async () => {
    if (assigned?.bookingId) await deleteBooking(admin, assigned.bookingId);
    await admin.auth.signOut().catch(() => {});
  });

  test('reduced-motion lets the keyboard path confirm swipe', async ({ page }) => {
    await signInAsSeededProvider(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoRoute(page, `${APP_URLS.provider}/jobs/${assigned.bookingId}`);
    const swipeHandle = page.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    await expect(swipeHandle).toBeVisible();
    await swipeHandle.focus();
    await page.keyboard.press('Enter');
    // "En route" is the timeline's permanent label for the on_the_way step and is
    // visible at every status, so it proves nothing. The next swipe control only
    // renders once the PATCH landed and the booking is on_the_way.
    await expect(
      page.getByRole('button', { name: /Swipe to mark arrived.*Press Enter or Space to confirm/i }),
    ).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('quality — offline resilience and retry', () => {
  let admin: ReturnType<typeof serviceClient>;
  let assigned: CreatedBooking;

  test.beforeAll(async () => {
    admin = serviceClient();
    await ensureProviderDocuments(admin);
    await ensureProviderLocation(admin);
    assigned = await createAssignedBooking(admin);
  });

  test.afterAll(async () => {
    if (assigned?.bookingId) await deleteBooking(admin, assigned.bookingId);
    await admin.auth.signOut().catch(() => {});
  });

  test('offline banner, transition failure retains state, and retry succeeds', async ({ page, context }) => {
    await signInAsSeededProvider(page);
    await gotoRoute(page, `${APP_URLS.provider}/jobs/${assigned.bookingId}`);

    // Go offline
    await context.setOffline(true);
    await expect(page.getByRole('status', { name: /offline/i })).toBeVisible();

    const swipeHandle = page.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    await expect(swipeHandle).toBeVisible();
    await swipeHandle.focus();
    await page.keyboard.press('Enter');

    // "Not saved" alert visible and "Swipe to start route" control still present.
    // Next.js mounts its own role="alert" route announcer, so a bare
    // getByRole('alert') is a strict-mode violation — scope by text.
    await expect(page.getByRole('alert').filter({ hasText: /Not saved/i })).toBeVisible();
    await expect(swipeHandle).toBeVisible();

    // Reconnect and retry
    await context.setOffline(false);
    const retryButton = page.getByRole('button', { name: 'Retry' });
    await expect(retryButton).toBeVisible();
    await retryButton.click();

    // The next control "Swipe to mark arrived" appears once PATCH lands
    await expect(
      page.getByRole('button', { name: /Swipe to mark arrived.*Press Enter or Space to confirm/i }),
    ).toBeVisible({ timeout: 15_000 });
  });
});



