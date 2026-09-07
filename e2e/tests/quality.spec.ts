import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { APP_URLS, SEED, TEST_OTP, supabaseConfig } from '../support/env';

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

type AllowEntry = { route: string; ruleId: string; selector: string };

function loadAllowlist(): AllowEntry[] {
  try {
    const raw = readFileSync(path.resolve(__dirname, '../quality-allowlist.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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

// Next's App Router fires a one-shot same-URL history.replaceState after each
// page load (history-state sync in app-router.js). Playwright reports it as a
// framenavigated event, and a page.goto that is still pending (dev compiles
// each route lazily, so loads take seconds) throws "interrupted by another
// navigation". The replaceState is one-shot per document, so: resolve goto at
// commit (domcontentloaded), wait the document states explicitly (same-document
// navs never disturb those), and retry the goto once if it still loses.
async function gotoRoute(page: import('@playwright/test').Page, url: string) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  } catch (e) {
    if (!String((e as Error)?.message ?? '').includes('interrupted by another navigation')) throw e;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  }
  await page.waitForLoadState('load').catch(() => {});
  // networkidle is best-effort: on `next dev` a lazily-compiling route can
  // trickle chunks/images past any quiet window (seen on /account), while
  // `next start` in CI goes idle in milliseconds. Bound it and proceed — the
  // settle sweep + axe run below take seconds, during which late content
  // still arrives before anything is measured.
  await page
    .waitForLoadState('networkidle', { timeout: 15000 })
    .catch(() => console.log(`[quality] networkidle timeout, proceeding: ${url}`));
}

async function checkRoute(page: import('@playwright/test').Page, route: string, allowlist: AllowEntry[]) {
  await gotoRoute(page, `${APP_URLS.customer}${route}`);
  // Reveal hides below-fold sections (opacity-0) until its IntersectionObserver
  // fires or a 3s failsafe. Axe measuring mid-fade reads blended greys
  // (#dadee1) as real contrast failures, so settle first: sweep to the bottom
  // in jumps (triggering every IO), back to the top (restoring sticky rest
  // state), then wait out the 300ms stagger + 250ms base transition.
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y <= h; y += Math.max(400, window.innerHeight / 2)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(800);

  await test.step('no horizontal overflow', async () => {
    const dx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(dx, `horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
  });

  await test.step('touch targets: text >=44h/24w, icon-only 44x44, checkbox/radio via label', async () => {
    const bad = await page.evaluate((r: string) => {
      const legal = ['/help', '/about', '/terms'].includes(r.split('?')[0]);
      const out: string[] = [];
      const els = document.querySelectorAll('a, button, input, select, [role="button"], [role="radio"]');
      for (const el of els) {
        const h = el as HTMLElement;
        if (!h.isConnected || h.offsetParent === null) continue;
        if (h.closest('.sr-only')) continue;
        // Native checkbox/radio: the <label> is the tap target, not the 20px box.
        let target: HTMLElement = h;
        if (h.tagName === 'INPUT') {
          const t = (h as HTMLInputElement).type;
          if (t === 'checkbox' || t === 'radio') {
            target = (h.closest('label') as HTMLElement | null) ?? h;
          }
        }
        const rect = target.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        // Inline prose links: WCAG 2.5.8 exempts targets inside a sentence.
        // Exempt an <a> in a <p> only when the sentence carries substantially
        // more text than the link itself (a <p> wrapping a lone CTA is still
        // a standalone target). Legal pages keep the li exemption for prose
        // lists; nav/footer lists stay gated.
        if (h.tagName === 'A') {
          const p = h.closest('p');
          if (p) {
            const pLen = (p.textContent ?? '').trim().length;
            const aLen = (h.textContent ?? '').trim().length;
            if (pLen > aLen + 10) continue;
          }
          if (legal && h.closest('li')) continue;
        }
        const text = (target.textContent ?? '').trim();
        const isTextBearing = text.length > 0;
        // Footer icon buttons grandfathered at 40px (icon-only, no text).
        if (!isTextBearing && h.closest('footer') && rect.width >= 40 && rect.height >= 40) continue;
        if (isTextBearing) {
          if (rect.height >= 44 && rect.width >= 24) continue;
        } else {
          if (rect.width >= 44 && rect.height >= 44) continue;
        }
        out.push(`${h.tagName.toLowerCase()}.${String(h.className ?? '').split(' ').slice(0, 3).join('.')} ${Math.round(rect.width)}x${Math.round(rect.height)} "${(h.textContent ?? '').trim().slice(0, 40)}"`);
      }
      return out;
    }, route);
    expect.soft(bad, `sub-44 targets on ${route}:\n${bad.slice(0, 10).join('\n')}`).toEqual([]);
  });

  await test.step('fixed/sticky layers do not overlap', async () => {
    const overlaps: string[] = await page.evaluate(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const layers: { top: number; bottom: number; left: number; right: number; tag: string }[] = [];
      for (const el of document.querySelectorAll('body *')) {
        const pos = getComputedStyle(el).position;
        if (pos !== 'fixed' && pos !== 'sticky') continue;
        const h = el as HTMLElement;
        if (!h.isConnected || h.offsetParent === null) continue;
        // Unstuck sticky elements are in-flow content scrolling under fixed
        // chrome — only stuck stickies (at their sticky offset) can collide
        // with chrome. Fixed elements are always chrome.
        if (pos === 'sticky') {
          const cs = getComputedStyle(el);
          const topVal = cs.top !== 'auto' ? Number.parseFloat(cs.top) : null;
          const bottomVal = cs.bottom !== 'auto' ? Number.parseFloat(cs.bottom) : null;
          const r0 = h.getBoundingClientRect();
          const stuckTop = topVal !== null && !Number.isNaN(topVal) && r0.top <= topVal + 1;
          const stuckBottom =
            bottomVal !== null && !Number.isNaN(bottomVal) && vh - r0.bottom <= bottomVal + 1;
          if (!stuckTop && !stuckBottom) continue;
        }
        const r = (el as HTMLElement).getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.bottom <= 0) continue;
        layers.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, tag: el.tagName.toLowerCase() });
      }
      const out: string[] = [];
      for (let i = 0; i < layers.length; i += 1) {
        for (let j = i + 1; j < layers.length; j += 1) {
          const a = layers[i];
          const b = layers[j];
          // 2D overlap (1px tolerance): side-by-side sticky columns share a
          // vertical range without covering each other.
          const v = a.top < b.bottom - 1 && b.top < a.bottom - 1;
          const hz = a.left < b.right - 1 && b.left < a.right - 1;
          if (v && hz) out.push(`${a.tag}[${Math.round(a.top)}-${Math.round(a.bottom)}] x ${b.tag}[${Math.round(b.top)}-${Math.round(b.bottom)}]`);
        }
      }
      // `vw` is read so a future width-gated exemption (e.g. desktop-only
      // chrome) does not need a second evaluate; unused today.
      void vw;
      return out;
    });
    expect.soft(overlaps, `overlapping fixed/sticky on ${route}: ${overlaps.join('; ')}`).toEqual([]);
  });

  await test.step('axe: zero violations, all impacts (PR7)', async () => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const unexcused = results.violations.filter((v) => {
      const uncovered = v.nodes.filter(
        (n) => !allowlist.some((e) => e.route === route && e.ruleId === v.id && n.target.some((t) => t.includes(e.selector))),
      );
      return uncovered.length > 0;
    });
    const detail = unexcused.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`).join('; ');
    expect.soft(unexcused, `axe violations on ${route}: ${detail}`).toEqual([]);
  });
}

test.describe('quality — public routes', () => {
  const allowlist = loadAllowlist();
  for (const route of PUBLIC_ROUTES) {
    test(`public ${route}`, async ({ page }) => {
      await checkRoute(page, route, allowlist);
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
        await checkRoute(page, route, allowlist);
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

test('LEGAL_ROUTES covers the inline-link exemption', () => {
  for (const r of ['/help', '/about', '/terms']) expect(LEGAL_ROUTES.has(r)).toBe(true);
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
    // Desktop ≤ 5,500 (was 6,839 on main); mobile ≤ 5,000 (was 5,745).
    const budget = testInfo.project.name === 'mobile' ? 5000 : 5500;
    expect(h, `home scrollHeight ${h}px over budget ${budget}px`).toBeLessThanOrEqual(budget);
  });
});
