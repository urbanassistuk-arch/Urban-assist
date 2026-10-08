// Manual-checklist runner for PR #175 (admin bookings pagination).
// Usage: set -a; . apps/admin/.env; set +a; node pr175-check.mjs
import { chromium } from '@playwright/test';
import crypto from 'node:crypto';

const BASE = 'http://localhost:3002';
const EMAIL = process.env.ADMIN_EMAIL || 'e2e-admin@urbanassist.internal';
const PASSWORD = process.env.ADMIN_PASSWORD || process.env.E2E_ADMIN_PASSWORD;
if (!PASSWORD) throw new Error('E2E_ADMIN_PASSWORD missing');

const results = [];
function gate(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' — ' + detail : ''}`);
}

function b32(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const c = s.trim().replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, v = 0; const out = [];
  for (const ch of c) { v = (v << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function totp(secret, t = Date.now()) {
  const counter = Math.floor(t / 30000);
  const buf = Buffer.alloc(8); buf.writeUInt32BE(0, 0); buf.writeUInt32BE(counter, 4);
  const h = crypto.createHmac('sha1', b32(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, '0');
}

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Six-digit code').waitFor({ timeout: 20000 });
  const mk = page.getByText('Manual key:');
  if (!(await mk.isVisible().catch(() => false))) throw new Error('No enrolment screen; run bootstrap-admin --reset-mfa');
  const secret = (await mk.textContent()).split('Manual key:')[1].trim().replace(/\s+/g, '');
  for (const skew of [0, -30000, 30000]) {
    await page.getByLabel('Six-digit code').fill(totp(secret, Date.now() + skew));
    await page.locator('form button[type="submit"]').last().click();
    try { await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 }); return; } catch {}
  }
  throw new Error('TOTP verify failed');
}

const showing = async (page) => (await page.getByText(/Showing \d+–\d+ of \d+ booking/).first().textContent().catch(() => null));
const parseShowing = (s) => { const m = /Showing (\d+)–(\d+) of (\d+)/.exec(s || ''); return m ? { from: +m[1], to: +m[2], count: +m[3] } : null; };
const codes = async (page) => page.locator('.hidden.sm\\:block > div span.font-mono.text-muted').allTextContents();

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
try {
  await login(page);
  gate('login + TOTP', true, page.url());

  // 1. default view
  let r = await page.goto(`${BASE}/bookings`);
  let s = parseShowing(await showing(page));
  const nav = page.getByRole('navigation', { name: 'Pagination' });
  gate('/bookings 200 + "Showing 1–N of N"', r.status() === 200 && s && s.from === 1, JSON.stringify(s));
  gate('pager renders', await nav.isVisible().catch(() => false));
  const total = s?.count ?? 0;
  const pageCount25 = Math.max(1, Math.ceil(total / 25));

  // 2. ?page=999 redirects to last page
  r = await page.goto(`${BASE}/bookings?page=999`);
  await page.waitForLoadState('networkidle').catch(() => {});
  const u = new URL(page.url());
  const expectLast = Math.max(1, Math.ceil(total / 50));
  gate('?page=999 → redirect to last page', u.searchParams.get('page') === String(expectLast), `url=${u.pathname}${u.search} expected page=${expectLast}`);

  // 2b. ?status=disputed&page=2 on few/zero rows → empty state or page 1, no crash
  r = await page.goto(`${BASE}/bookings?status=disputed&page=2`);
  await page.waitForLoadState('networkidle').catch(() => {});
  const u2b = new URL(page.url());
  const body2b = await page.textContent('body');
  const s2b = parseShowing(body2b);
  const p2b = u2b.searchParams.get('page');
  const pageParamOk = !p2b || p2b === '1';
  const contentOk =
    (/No bookings yet/.test(body2b) || (s2b && s2b.from === 1)) &&
    !/Something went wrong/.test(body2b);
  gate(
    '?status=disputed&page=2 → empty or page 1, no crash',
    r.status() === 200 && pageParamOk && contentOk,
    `url=${u2b.pathname}${u2b.search} showing=${JSON.stringify(s2b)}`,
  );

  // 3. hostile params → page 1 defaults, no throw
  for (const q of ['page=0', 'limit=7', 'sort=drop_table', 'dir=x', 'from=abc', 'page=abc&limit=33&sort=password&dir=sideways']) {
    r = await page.goto(`${BASE}/bookings?${q}`);
    const body = await page.textContent('body');
    s = parseShowing(body);
    const ok = r.status() === 200 && (s ? s.from === 1 : /No bookings yet/.test(body)) && !/Application error|Internal Server Error/.test(body);
    gate(`hostile ?${q} renders page 1`, ok, JSON.stringify(s));
  }

  // 4. preset default sort
  await page.goto(`${BASE}/bookings?preset=needs_match`);
  const sched = page.locator('div.hidden.sm\\:flex a', { hasText: 'Scheduled' });
  const schedText = await sched.textContent().catch(() => '');
  const srText = await sched.locator('.sr-only').textContent().catch(() => '');
  const ok4 = srText.includes('sorted ascending') && schedText.includes('▲') && !page.url().includes('sort=');
  gate('preset=needs_match → Scheduled sorted ascending, no sort= in URL', ok4, `text=${schedText.trim()}`);

  // 5. filter on page 3 keeps limit, resets page
  await page.goto(`${BASE}/bookings?limit=25&page=${Math.min(3, pageCount25)}`);
  await page.locator('select[name="status"]').selectOption('completed');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await page.waitForLoadState('networkidle').catch(() => {});
  const u5 = new URL(page.url());
  gate('apply filter from page 3 → page 1, limit kept, status applied', !u5.searchParams.get('page') && u5.searchParams.get('limit') === '25' && u5.searchParams.get('status') === 'completed', u5.search);

  // 6. export href strips paging params
  await page.goto(`${BASE}/bookings?page=2&sort=total_pence&dir=desc&limit=25&status=completed`);
  const exportHref = await page.getByRole('link', { name: 'Export CSV' }).getAttribute('href');
  gate('export href has no page/sort/dir/limit, keeps status', /status=completed/.test(exportHref) && !/[?&](page|sort|dir|limit)=/.test(exportHref), exportHref);

  // 7. walk pages at limit=25 — no dupes, no skips
  const seen = new Map();
  let walked = 0;
  for (let p = 1; p <= pageCount25; p++) {
    await page.goto(`${BASE}/bookings?limit=25&page=${p}`);
    const cs = await codes(page);
    walked += cs.length;
    for (const c of cs) seen.set(c, (seen.get(c) ?? 0) + 1);
  }
  const dupes = [...seen].filter(([, n]) => n > 1).map(([c]) => c);
  gate(`walk ${pageCount25} pages @25: ${walked} rows, ${seen.size} unique, count=${total}`, dupes.length === 0 && seen.size === total, dupes.length ? 'dupes=' + dupes.join(',') : '');

  // 8. dropdown caps
  await page.goto(`${BASE}/bookings`);
  const prov = await page.locator('select[name="provider"] option').count();
  const cust = await page.locator('select[name="customer"] option').count();
  gate('provider/customer selects ≤ 501 options', prov <= 501 && cust <= 501, `provider=${prov} customer=${cust}`);

  // 9. sort header toggles dir
  await page.goto(`${BASE}/bookings`);
  await page.locator('div.hidden.sm\\:flex a', { hasText: 'Total' }).click();
  await page.waitForLoadState('networkidle').catch(() => {});
  const u9 = new URL(page.url());
  const firstTotals = await page.locator('.hidden.sm\\:block > div span.font-mono.text-ink').allTextContents();
  const pence = firstTotals.map((t) => Math.round(parseFloat(t.replace('£', '')) * 100));
  const descOk = pence.every((v, i) => i === 0 || pence[i - 1] >= v);
  gate('click Total → sort=total_pence&dir=desc&page=1, rows descending', u9.searchParams.get('sort') === 'total_pence' && u9.searchParams.get('dir') === 'desc' && u9.searchParams.get('page') === '1' && descOk, `${u9.search} first=${firstTotals.slice(0, 4).join(',')}`);
} catch (e) {
  gate('run aborted', false, String(e?.message || e).slice(0, 300));
  await page.screenshot({ path: process.env.TEMP + '/ua-pr175/abort.png' }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exitCode = failed ? 1 : 0;
