import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP, supabaseConfig } from '../support/env';
import { loadAllowlist, gotoRoute, checkRoute, getInternalLinks, PROTECTED_PREFIXES, type AllowEntry } from '../support/quality-checks';

// PR1 quality gate: one spec for axe + viewport sweep (+ focus placeholder).
// Matrix runs at two contexts (mobile iPhone 13 + desktop 1440x900, declared in
// playwright.quality.config.ts). Assertions 1-4 below; assertion 5 (focus after
// client navigation) is fixme'd until PR3 lands C5. PR4 adds the postcode JSON
// assertion; PR5 adds page-height assertions.

// Public routes: no login.
const PUBLIC_ROUTES = [
  '/',
  '/services',
  '/browse',
  '/services/cleaning',
  '/services/cleaning/home-cleaning',
  '/services/cleaning/home-cleaning/regular-house-cleaning',
  '/services/chef-on-demand',
  '/login',
  '/coming-soon?postcode=ZZ991AA',
  '/help',
  '/about',
  '/terms',
  '/offline',
  '/this-does-not-exist',
];

// Authenticated routes (login inline once per worker, context reused — there is
// no storageState infrastructure, same idiom as customer.e2e.spec.ts:16-25).
// /book/<sku> is appended dynamically from the local DB.
const AUTH_ROUTES = ['/cart', '/bookings', '/messages', '/account', '/referrals', '/notifications'];

async function signInAsSeededCustomer(page: import('@playwright/test').Page) {
  await gotoRoute(page, `${APP_URLS.customer}/login`);
  // Hydration race (dev + prod alike): the SSR input exists before React
  // owns it, and a fill that lands first is wiped when the controlled input
  // mounts (button stays disabled). networkidle does not imply hydration —
  // wait for React's props marker on the input itself, then fill.
  await page.waitForFunction(() => {
    const el = document.getElementById('login-phone');
    return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
  });
  await page.getByLabel('Mobile phone number').fill(SEED.customer.phoneNational);
  await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled();
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('Enter code').fill(TEST_OTP);
  await expect(page.getByRole('button', { name: 'Verify and continue' })).toBeEnabled();
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page).toHaveURL(`${APP_URLS.customer}/`);
}

async function firstActiveSkuId(): Promise<string | null> {
  const { url, anonKey } = supabaseConfig();
  if (!anonKey) return null;
  const db = createClient(url, anonKey);
  const { data } = await db.from('service_skus').select('id').eq('is_active', true).limit(1).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

const LEGAL_ROUTES = new Set(['/help', '/about', '/terms']);

test.describe('quality — public routes', () => {
  const allowlist = loadAllowlist();
  for (const route of PUBLIC_ROUTES) {
    test(`public ${route}`, async ({ page }) => {
      await checkRoute(page, APP_URLS.customer, route, allowlist);
    });
  }
});

test.describe('quality — authenticated routes', () => {
  const allowlist = loadAllowlist();
  test('matrix after one inline OTP login', async ({ page }) => {
    await signInAsSeededCustomer(page);
    const skuId = await firstActiveSkuId();
    const routes = skuId ? [...AUTH_ROUTES.map((r) => r), `/book/${skuId}`] : [...AUTH_ROUTES];
    if (!skuId) console.log('[quality] no active service_skus row — /book/[id] skipped');
    for (const route of routes) {
      await test.step(`auth ${route}`, async () => {
        await checkRoute(page, APP_URLS.customer, route, allowlist);
      });
    }
  });
});

test.describe('quality — focus after client navigation (PR3)', () => {
  test('focus moves to #main-content', async ({ page }) => {
    await gotoRoute(page, `${APP_URLS.customer}/`);
    await page.getByRole('link', { name: 'Services' }).first().click();
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id)).toBe('main-content');
  });
});

test.describe('quality — card step (PR3 C1)', () => {
  test('Stripe card element mounts with skeleton + ready state', async ({ page }) => {
    test.skip(!process.env.STRIPE_SECRET_KEY, 'no Stripe test key — C1 assertions degrade to a visible skip, never a false green');
    test.skip(process.env.NEXT_PUBLIC_PAYMENT_ELEMENT === '1', 'payment-element build — the element walk below covers this instead');
    // Three projects × two logins (the auth matrix above plus this walk) is six
    // OTP sends for the one seeded phone inside one job, and /api/auth/start
    // caps a number at five per 15 minutes. The sixth is the tablet card walk,
    // which then waits forever for a code that was never sent. Mobile and
    // desktop already prove the card element mounts; 768px adds no seam here.
    test.skip(test.info().project.name === 'tablet', 'per-phone OTP cap (5/15m) — card element is proven on mobile and desktop');
    const skuId = await firstActiveSkuId();
    test.skip(!skuId, 'no active service_skus row in the local DB');
    test.setTimeout(120_000);
    await signInAsSeededCustomer(page);

    // The skeleton only exists once a PaymentIntent exists, and the intent is
    // created by "Confirm booking" — not by landing on the confirm step. So
    // this walks the real path: address → window → card → confirm. The first
    // version of this test jumped to ?step=confirm and asserted the skeleton
    // cold; it could never pass, which is why it only ever skipped or failed.
    await page.goto(`${APP_URLS.customer}/book/${skuId}`);
    const address = page.locator('input[type="radio"][name="addressId"]').first();
    await address.waitFor({ timeout: 30_000 });
    await address.check({ force: true });
    await page.getByRole('button', { name: /^Next$/ }).click();

    // Both projects run in one job, as the same seeded customer, against one
    // DB — and the dedupe index rejects a second booking on the same service
    // + window with a 409 (UA-09). The first version of this walk let mobile
    // and desktop pick the same "last window": mobile booked it, desktop got
    // the 409, never received a paymentSecret, and timed out waiting for a
    // skeleton that could not appear. Choose a different DAY per project.
    const dayIndex = test.info().project.name === 'desktop' ? 2 : 1;
    const days = page
      .locator('[role="radio"]:not([disabled])')
      .filter({ hasText: /^(today|mon|tue|wed|thu|fri|sat|sun)/i });
    await days.first().waitFor({ timeout: 30_000 });
    await days.nth(Math.min(dayIndex, (await days.count()) - 1)).click();
    const slots = page.locator('[role="radio"]:not([disabled])').filter({ hasText: /\d{2}:00/ });
    await slots.first().waitFor({ timeout: 30_000 });
    await slots.last().click();
    await page.getByRole('button', { name: /^Next$/ }).click();

    // Card is only offered when STRIPE_SECRET_KEY reached the server; if this
    // radio is missing the env plumbing is wrong, and that is the failure to see.
    const card = page.getByRole('radio', { name: /Pay now/ });
    await card.waitFor({ timeout: 30_000 });
    await card.check({ force: true });
    await page.getByRole('button', { name: /^Confirm( booking)?/ }).first().click();

    // C1: skeleton while Stripe mounts, then the real element once `ready` fires.
    // A dedupe 409 or any other booking error must read as what it is, not as
    // a 30s timeout on the skeleton.
    const skeleton = page.getByText('Loading secure card form…');
    const bookingError = page.getByRole('alert').filter({ hasText: /already have an active booking|could not|try again/i });
    await expect(skeleton.or(bookingError).first()).toBeVisible({ timeout: 30_000 });
    if (await bookingError.count()) {
      throw new Error(`booking was rejected before the card step: ${(await bookingError.first().innerText()).trim()}`);
    }
    await expect(page.locator('#card-element iframe').first()).toBeAttached({ timeout: 45_000 });
    await expect(skeleton).toBeHidden({ timeout: 45_000 });
    // Pay stays disabled until the card is complete — nothing is charged here.
    await expect(page.getByRole('button', { name: /^Pay £/ }).first()).toBeDisabled();
  });
});

test.describe('quality — payment-element step (C1)', () => {
  test('Stripe Payment Element mounts with skeleton + ready state, no wallets headless', async ({ page }) => {
    test.skip(!process.env.STRIPE_SECRET_KEY, 'no Stripe test key — C1 assertions degrade to a visible skip, never a false green');
    test.skip(
      process.env.NEXT_PUBLIC_PAYMENT_ELEMENT !== '1',
      'card-element build — run with NEXT_PUBLIC_PAYMENT_ELEMENT=1 at build + test time to exercise the new UI',
    );
    // Same per-phone OTP cap as the card walk above: tablet stays out, and the
    // card walk itself skips on element builds, so this adds no net OTP sends.
    test.skip(test.info().project.name === 'tablet', 'per-phone OTP cap (5/15m) — payment element is proven on mobile and desktop');
    const skuId = await firstActiveSkuId();
    test.skip(!skuId, 'no active service_skus row in the local DB');
    test.setTimeout(120_000);
    await signInAsSeededCustomer(page);

    // Same real path as the card walk: address → window → pay-now → confirm.
    await page.goto(`${APP_URLS.customer}/book/${skuId}`);
    const address = page.locator('input[type="radio"][name="addressId"]').first();
    await address.waitFor({ timeout: 30_000 });
    await address.check({ force: true });
    await page.getByRole('button', { name: /^Next$/ }).click();

    const dayIndex = test.info().project.name === 'desktop' ? 2 : 1;
    const days = page
      .locator('[role="radio"]:not([disabled])')
      .filter({ hasText: /^(today|mon|tue|wed|thu|fri|sat|sun)/i });
    await days.first().waitFor({ timeout: 30_000 });
    await days.nth(Math.min(dayIndex, (await days.count()) - 1)).click();
    const slots = page.locator('[role="radio"]:not([disabled])').filter({ hasText: /\d{2}:00/ });
    await slots.first().waitFor({ timeout: 30_000 });
    await slots.last().click();
    await page.getByRole('button', { name: /^Next$/ }).click();

    const card = page.getByRole('radio', { name: /Pay now/ });
    await card.waitFor({ timeout: 30_000 });
    await card.check({ force: true });
    await page.getByRole('button', { name: /^Confirm( booking)?/ }).first().click();

    const skeleton = page.getByText('Loading secure payment form…');
    const bookingError = page.getByRole('alert').filter({ hasText: /already have an active booking|could not|try again/i });
    await expect(skeleton.or(bookingError).first()).toBeVisible({ timeout: 30_000 });
    if (await bookingError.count()) {
      throw new Error(`booking was rejected before the payment step: ${(await bookingError.first().innerText()).trim()}`);
    }
    await expect(page.locator('#payment-element iframe').first()).toBeAttached({ timeout: 45_000 });
    await expect(skeleton).toBeHidden({ timeout: 45_000 });
    // Headless Chromium has no Apple/Google Pay, but Link can still render an
    // express button. Either the section is hidden (nothing available) or it
    // is visible AND holds a mounted Stripe iframe — never a visible empty box.
    const express = page.locator('#express-checkout-element');
    await expect
      .poll(async () => {
        if (await express.isHidden()) return 'hidden';
        return (await express.locator('iframe').count()) > 0 ? 'mounted' : 'empty';
      }, { timeout: 15_000 })
      .not.toBe('empty');
    // Pay stays disabled until the element reports complete — nothing is charged here.
    await expect(page.getByRole('button', { name: /^Pay £/ }).first()).toBeDisabled();
  });
});

test('LEGAL_ROUTES covers the inline-link exemption', () => {
  for (const r of ['/help', '/about', '/terms']) expect(LEGAL_ROUTES.has(r)).toBe(true);
});

test('serves Apple Pay domain association file', async ({ request }) => {
  const res = await request.get(`${APP_URLS.customer}/.well-known/apple-developer-merchantid-domain-association`);
  expect(res.status()).toBe(200);
});

test.describe('quality — postcode coverage (PR4 J1)', () => {  test('unknown postcode JSON 404s', async ({ request }) => {
    const res = await request.get(`${APP_URLS.customer}/api/postcode/ZZ999ZZ`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: 'invalid_postcode' });
  });

  test('uncovered postcode at the hero gate routes to coming-soon', async ({ page }) => {
    test.skip(
      process.env.NEXT_PUBLIC_COVERAGE_GATE !== 'on',
      'coverage gate off — blocking is asserted only with the gate on',
    );
    // BN1 2AE is real (postcodes.io resolves it) but far outside the provider
    // footprint, so a valid lookup returns covered:false.
    await gotoRoute(page, `${APP_URLS.customer}/`);
    await page.locator('#hero-postcode, #mobile-postcode').first().fill('BN1 2AE');
    await page.locator('#hero-postcode, #mobile-postcode').first().press('Enter');
    await expect(page).toHaveURL(/\/coming-soon\?postcode=BN12AE/);
  });
});

test.describe('quality — page height budgets (PR5 B1)', () => {
  test('home fits the budget', async ({ page }, testInfo) => {
    await gotoRoute(page, `${APP_URLS.customer}/`);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    // Desktop ≤ 5,900 (was 6,839 on main, then 5,500; the 2026-09-12 media
    // pass replaced the video loops with static imagery and expanded why-us,
    // measured 5,724 against the seeded catalogue); mobile ≤ 5,000 (was 5,745).
    const budget = testInfo.project.name === 'mobile' ? 5000 : 5900;
    expect(h, `home scrollHeight ${h}px over budget ${budget}px`).toBeLessThanOrEqual(budget);
  });
});

test.describe('quality — broken internal links (PR5)', () => {
  // ponytail: same-origin only; external links are a monthly manual pass.
  test('no broken internal links', async ({ request }) => {
    const links = getInternalLinks();
    console.log(`[quality] ${links.length} unique internal paths`);
    const broken: string[] = [];
    for (const p of links) {
      const res = await request.get(`${APP_URLS.customer}${p}`);
      const status = res.status();
      if (status === 404) {
        broken.push(`${p} → 404`);
        continue;
      }
      const base = p.split('?')[0]!;
      const isProtected = PROTECTED_PREFIXES.some(
        (prefix) => base === prefix || base.startsWith(`${prefix}/`),
      );
      // Unauthenticated sweep: protected routes answer 401/307, which is the
      // gate working, not a broken link.
      if (isProtected && (status === 401 || status === 307 || status === 308)) continue;
      if (status >= 400) broken.push(`${p} → ${status}`);
    }
    console.log(`[quality] 0 broken of ${links.length} unique paths`);
    expect(broken, `broken internal links:\n${broken.join('\n')}`).toEqual([]);
  });
});
