import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { APP_URLS } from './env';

export type AllowEntry = { route: string; ruleId: string; selector: string; pr?: string };

// PR1 gate: bare root-layout defaults. A crawled INDEXABLE route rendering one
// of these has no per-route metadata.
const BARE_DEFAULT_TITLES = [
  'Urban Assist — Home Services in the UK', // apps/customer/app/layout.tsx:28
  'Urban Assist Pro — earn on your schedule', // apps/provider/app/layout.tsx:25
  'Urban Assist Admin', // apps/admin/app/layout.tsx:25
];

// Crawled routes excused from the per-route-title assertion: auth-gated,
// robots-disallowed AND noindex, so crawlers never see their titles. PR1
// "Must NOT change" forbids titling them (they add nothing). Any indexable
// route added to a sweep without metadata fails the gate instead of shipping
// the bare default.
const TITLE_EXEMPT_ROUTES = new Set(['/account', '/notifications']);

// Provider/admin sweeps share checkRoute, but both apps are fully
// robots-disallowed + noindex (PR1) with no per-route titles by design —
// their acceptance is the robots/noindex curls, not titles. The ≠default
// assertion only applies to the indexed customer app.
function isCustomerBaseUrl(baseUrl: string): boolean {
  return baseUrl === APP_URLS.customer;
}

// PR5: broken-link sweep. Same-origin only; external links remain a monthly
// manual pass.
// ponytail: same-origin only; external links are a monthly manual pass, add
// lychee if they ever matter.
export const PROTECTED_PREFIXES = [
  '/account',
  '/bookings',
  '/messages',
  '/notifications',
  '/referrals',
  '/reviews',
];

// Deduped across the sweep: every checkRoute call adds to this set, and the
// final "no broken internal links" test requests each unique path once.
export const collectedInternalLinks = new Set<string>();

export function clearInternalLinks(): void {
  collectedInternalLinks.clear();
}

export function getInternalLinks(): string[] {
  return [...collectedInternalLinks].sort();
}

export async function collectInternalLinks(page: Page): Promise<void> {
  const hrefs = await page.$$eval('a[href]', (els) =>
    els.map((el) => (el as HTMLAnchorElement).getAttribute('href') ?? ''),
  );
  for (const raw of hrefs) {
    if (!raw) continue;
    const href = raw.trim();
    if (!href) continue;
    if (href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    if (href.startsWith('#')) continue;
    if (href.startsWith('javascript:')) continue;
    // Same-origin only: path-absolute links. External http(s),
    // protocol-relative (//), and hash-only are excluded by construction.
    if (!href.startsWith('/')) continue;
    if (href.startsWith('//')) continue;
    const path = href.split('#')[0]!;
    if (!path) continue;
    collectedInternalLinks.add(path);
  }
}

export function loadAllowlist(fileName = 'quality-allowlist.json'): AllowEntry[] {
  try {
    const raw = readFileSync(path.resolve(__dirname, `../${fileName}`), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Next's App Router fires a one-shot same-URL history.replaceState after each
// page load (history-state sync in app-router.js). Playwright reports it as a
// framenavigated event, and a page.goto that is still pending (dev compiles
// each route lazily, so loads take seconds) throws "interrupted by another
// navigation". The replaceState is one-shot per document, so: resolve goto at
// commit (domcontentloaded), wait the document states explicitly (same-document
// navs never disturb those), and retry the goto once if it still loses.
export async function gotoRoute(page: Page, url: string) {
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

export async function checkRoute(
  page: Page,
  baseUrl: string,
  route: string,
  allowlist: AllowEntry[],
  opts?: { reportOnlyTapTargets?: boolean },
) {
  await gotoRoute(page, `${baseUrl}${route}`);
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

  await test.step('cookies: allowlist only — any new cookie fails (PR2)', async () => {
    // PR2: only strictly-necessary cookies exist (Supabase session + Stripe
    // fraud/payment) and Vercel Web Analytics is cookieless. Any new cookie
    // name here means a cookie-setting tag shipped — that forces the consent-
    // banner conversation before it goes live.
    // ponytail: prefix allowlist, not an exact set — sb- covers Supabase
    // session splits (.0/.1); add a banner the day a non-matching name appears.
    const cookies = await page.context().cookies();
    const bad = cookies.filter((c) => !/^(sb-|__stripe_)/.test(c.name));
    expect(
      bad.map((c) => `${c.name} (${c.domain})`),
      `new cookie(s) on ${route} — update cookie-reference + add a consent banner`,
    ).toEqual([]);
  });

  await test.step('page title is per-route, not the bare default (PR1)', async () => {
    const title = (await page.title()).trim();
    expect(title, `empty document.title on ${route}`).not.toBe('');
    // Exact-equality denylist, not substring: the customer template
    // '%s — Urban Assist' means a titled page (e.g. 'Cleaners — Urban Assist')
    // never EQUALS the default, so only the bare fallback fails.
    if (isCustomerBaseUrl(baseUrl) && !TITLE_EXEMPT_ROUTES.has(route.split('?')[0])) {
      expect(
        BARE_DEFAULT_TITLES,
        `bare default title "${title}" on ${route} — add per-route metadata`,
      ).not.toContain(title);
    }
  });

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
    if (opts?.reportOnlyTapTargets) {
      if (bad.length > 0) {
        console.log(`[quality] sub-44 targets on ${route}:\n${bad.slice(0, 10).join('\n')}`);
      }
    } else {
      expect.soft(bad, `sub-44 targets on ${route}:\n${bad.slice(0, 10).join('\n')}`).toEqual([]);
    }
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
      // An entry excuses a node when its selector appears in axe's target
      // (the shortest unique selector, e.g. `.py-2`) OR in the node's outer
      // HTML. Targets are brittle — axe picked `.py-2` for a div whose
      // meaningful class is `overflow-y-auto` — so allowlists name a class
      // from the markup instead.
      const uncovered = v.nodes.filter(
        (n) =>
          !allowlist.some(
            (e) =>
              e.route === route &&
              e.ruleId === v.id &&
              (n.target.some((t) => String(t).includes(e.selector)) || (n.html ?? '').includes(e.selector)),
          ),
      );
      return uncovered.length > 0;
    });
    const detail = unexcused.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`).join('; ');
    expect.soft(unexcused, `axe violations on ${route}: ${detail}`).toEqual([]);
  });

  await test.step('collect internal links (PR5)', async () => {
    await collectInternalLinks(page);
  });
}
