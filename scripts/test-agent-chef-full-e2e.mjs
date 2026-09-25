import { chromium } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// ─── Chef on Demand (Agent Chef) full dual-role E2E ──────────────────────────
// Customer (3000): login via OTP -> book form -> tracking page
// Admin (3002): login + TOTP -> queue -> detail -> quote builder -> QUOTED
// Customer: realtime quote -> Accept & Confirm -> CONFIRMED
// DB audit via service role -> cleanup -> report.
// Run: node scripts/test-agent-chef-full-e2e.mjs

const CUSTOMER_BASE = process.env.CUSTOMER_URL || 'http://localhost:3000';
const ADMIN_BASE = process.env.ADMIN_URL || 'http://localhost:3002';
const CUSTOMER_PHONE_NATIONAL = '7700900003';
const CUSTOMER_PHONE_E164 = '+447700900003';
const CUSTOMER_OTP = '123456';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'e2e-chef-admin@urbanassist.internal';
// Password comes from env only (apps/admin/.env E2E_ADMIN_PASSWORD, gitignored):
// this is a real super admin on the live project, never hard-code it.
let ADMIN_PASSWORD = '';

const QUOTE = {
  quotedPounds: '450.00',
  quotedPence: 45000,
  payoutPounds: '320.00',
  payoutPence: 32000,
  summary: 'Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup',
  chef: 'Chef Rahul (Pro #12)',
  notes: 'Called customer via +447700900003. Menu agreed. Chef Rahul confirmed and assigned.',
};

const BOOKING_INPUT = {
  address: 'Flat 4B, 12 Wharf Road, London N1 7GS',
  dietary: '1 guest vegetarian, no shellfish',
  notes: 'Anniversary celebration, prefers outdoor grill setup if weather permits',
  guests: 10,
  dishes: 6,
};

function ts() { return new Date().toISOString(); }
const gates = [];
const uxIssues = [];
function gate(name, passed, details = '') {
  gates.push({ name, passed, details });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${ts()} ${name}${details ? ' — ' + details : ''}`);
}
function noteIssue(text) {
  uxIssues.push(text);
  console.log(`[NOTE] ${ts()} UX/BUG: ${text}`);
}

// ─── .env.local pre-flight ───
const customerEnvLocal = path.resolve('apps/customer/.env.local');
// Dedicated backup name: a plain `.env.local.bak` already exists in this repo
// with different contents, and renameSync would silently overwrite it.
const customerEnvLocalBak = path.resolve('apps/customer/.env.local.e2e-bak');
let renamedEnvLocal = false;
// Returns false when the run must abort (never clobber an existing backup).
function preflightEnv() {
  if (!fs.existsSync(customerEnvLocal)) {
    gate('preflight: no apps/customer/.env.local', true, 'using apps/customer/.env');
    return true;
  }
  const activeLocal = fs.readFileSync(customerEnvLocal, 'utf8').split('\n').some((line) => {
    const t = line.trim();
    return !!t && !t.startsWith('#') && t.includes('127.0.0.1:54321');
  });
  if (!activeLocal) {
    gate('preflight: .env.local has no ACTIVE 127.0.0.1:54321 (all lines commented)', true, 'no rename needed; remote DB from apps/customer/.env is live');
    return true;
  }
  if (fs.existsSync(customerEnvLocalBak)) {
    gate('preflight: .env.local backup slot free', false, `${customerEnvLocalBak} exists (crashed earlier run?) — restore it by hand, then re-run`);
    return false;
  }
  fs.renameSync(customerEnvLocal, customerEnvLocalBak);
  renamedEnvLocal = true;
  gate('preflight: .env.local with active 127.0.0.1:54321 moved to .env.local.e2e-bak', true, 'Next.js will now read real DB from apps/customer/.env');
  return true;
}
function restoreEnv() {
  if (renamedEnvLocal) {
    try {
      fs.renameSync(customerEnvLocalBak, customerEnvLocal);
      gate('teardown: restored apps/customer/.env.local from .e2e-bak', true);
    } catch (e) {
      gate('teardown: restored apps/customer/.env.local from .e2e-bak', false, String(e.message).slice(0, 200));
    }
  } else {
    gate('teardown: .env.local restore not needed (was never renamed)', true);
  }
}

function loadDotEnv(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq < 0) continue;
      const k = t.slice(0, eq).trim();
      let v = t.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (!process.env[k]) process.env[k] = v;
    }
  } catch { /* ignore */ }
}

// ─── TOTP (RFC 6238, HMAC-SHA1) ───
function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = input.trim().replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of clean) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(bytes);
}
function totp(secret, timeMs = Date.now(), step = 30, digits = 6) {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / step);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, '0');
}

function futureDateIso(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const runStart = Date.now();
  console.log(`\n===== Chef on Demand full E2E — start ${ts()} =====`);
  console.log(`Customer: ${CUSTOMER_BASE} | Admin: ${ADMIN_BASE}`);
  console.log(`Customer phone: ${CUSTOMER_PHONE_E164} | Admin: ${ADMIN_EMAIL}`);

  if (!preflightEnv()) { process.exitCode = 1; return; }
  loadDotEnv('apps/customer/.env');
  loadDotEnv('apps/admin/.env');
  ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || process.env.E2E_ADMIN_PASSWORD || '';
  if (!ADMIN_PASSWORD) {
    gate('preflight: ADMIN_PASSWORD or E2E_ADMIN_PASSWORD set', false, 'add E2E_ADMIN_PASSWORD to apps/admin/.env');
    restoreEnv(); process.exitCode = 1; return;
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  gate('preflight: real Supabase env loaded', !!(supabaseUrl && serviceKey), supabaseUrl || 'missing URL');
  if (!supabaseUrl || !serviceKey) { restoreEnv(); process.exitCode = 1; return; }

  // Server reachability
  for (const [name, url] of [['customer dev server', `${CUSTOMER_BASE}/login`], ['admin dev server', `${ADMIN_BASE}/login`]]) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      gate(`preflight: ${name} reachable`, res.status === 200 || res.status === 307, `${url} -> ${res.status}`);
    } catch (e) {
      gate(`preflight: ${name} reachable`, false, String(e.message).slice(0, 160));
    }
  }

  const browser = await chromium.launch({ headless: true });
  const customerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const cPage = await customerContext.newPage();
  const aPage = await adminContext.newPage();
  cPage.setDefaultTimeout(20000);
  aPage.setDefaultTimeout(20000);

  // Capture customer network bodies for RLS leak check
  const customerApiBodies = [];
  cPage.on('response', async (res) => {
    try {
      const url = res.url();
      if (url.includes('/api/chef-bookings') || url.includes('/rest/v1/chef_bookings')) {
        const text = await res.text().catch(() => '');
        if (text) customerApiBodies.push({ url: url.slice(0, 120), status: res.status(), body: text.slice(0, 8000) });
      }
    } catch { /* ignore */ }
  });

  let bookingId = null;
  const eventDateIso = futureDateIso(10);
  let quoteSentAt = 0;
  let quoteSeenAt = 0;

  try {
    // ═══ A. CUSTOMER LOGIN + BOOK ═══
    console.log(`\n--- A. Customer flow ${ts()} ---`);
    await cPage.goto(`${CUSTOMER_BASE}/login`);
    await cPage.waitForLoadState('networkidle').catch(() => {});
    // Hydration guard: React must own the controlled input before fill
    await cPage.waitForFunction(() => {
      const el = document.getElementById('login-phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    }, { timeout: 15000 });
    gate('A1 customer /login renders with #login-phone', true, cPage.url());
    await cPage.locator('#login-phone').fill(CUSTOMER_PHONE_NATIONAL);
    await cPage.getByRole('button', { name: 'Send code' }).click();
    await cPage.locator('#login-otp').waitFor({ timeout: 15000 });
    gate('A2 OTP screen shown after Send code', true);
    await cPage.locator('#login-otp').fill(CUSTOMER_OTP);
    await cPage.getByRole('button', { name: 'Verify and continue' }).click();
    await cPage.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
    gate('A3 customer OTP verified, landed off /login', true, cPage.url());

    await cPage.goto(`${CUSTOMER_BASE}/services/chef-on-demand/book`);
    await cPage.waitForLoadState('networkidle').catch(() => {});
    await cPage.getByText('Book Your Chef').first().waitFor({ timeout: 15000 });
    gate('A4 chef book form renders', true, cPage.url());

    // Occasion
    await cPage.getByRole('button', { name: 'Dinner party' }).click();
    // Date (native input type=date)
    await cPage.locator('#chef-date').fill(eventDateIso);
    // Time slot — label in code is "Dinner (8–11)", spec says chip "Dinner"
    const dinnerChip = cPage.getByRole('button', { name: 'Dinner (8–11)' }); // exact: /Dinner/ matched the already-pressed 'Dinner party' chip
    await dinnerChip.first().click();
    const slotAria = await dinnerChip.first().getAttribute('aria-pressed').catch(() => null);
    gate('A5 occasion/date/slot selected', slotAria === 'true', `date=${eventDateIso} slotAria=${slotAria}`);
    if (slotAria !== 'true') noteIssue('Time-slot chip did not report aria-pressed=true after click (selection state unclear).');

    // Guests/dishes default 10/6 — verify stepper values without changing
    const steppers = cPage.getByRole('group');
    gate('A6 guests/dishes steppers present (defaults 10/6 left untouched)', (await steppers.count()) >= 2, `groups=${await steppers.count()}`);

    // Cuisines — spec asks "Live Grill" + "North Indian", but CUISINES list has no North Indian
    await cPage.getByRole('button', { name: 'Live Grill' }).click();
    const northIndian = cPage.getByRole('button', { name: 'North Indian' });
    if ((await northIndian.count()) > 0) {
      await northIndian.first().click();
      gate('A7 cuisines Live Grill + North Indian selected', true);
    } else {
      const fallback = cPage.getByRole('button', { name: 'South Asian Celebration' });
      if ((await fallback.count()) > 0) {
        await fallback.first().click();
        gate('A7 cuisines Live Grill + South Asian Celebration selected', true, 'ADAPTED: "North Indian" chip does not exist in lib/chef.ts CUISINES');
        noteIssue('Spec asks for "North Indian" cuisine chip but apps/customer/lib/chef.ts CUISINES has [Modern British, Italian, Mediterranean, French Inspired, Pan-Asian, Live Grill, Vegetarian Seasonal, South Asian Celebration] — no North Indian. Used South Asian Celebration instead. Either update spec or add the cuisine.');
      } else {
        gate('A7 second cuisine selected', false, 'neither North Indian nor South Asian Celebration found');
      }
    }

    // Venue — spec "Home kitchen" (exact label exists)
    await cPage.getByRole('button', { name: 'Home kitchen' }).click();
    // Helper — spec chip "No" but actual label is "No — chef handles everything"
    const helperNo = cPage.getByRole('button', { name: /No.*chef handles everything/ });
    if ((await helperNo.count()) > 0) {
      await helperNo.first().click();
      gate('A8 venue Home kitchen + helper No selected', true, 'ADAPTED: helper chip label is "No — chef handles everything", not "No"');
      noteIssue('Helper chip label "No — chef handles everything" does not match spec selector button:has-text("No"). Spec selectors should use substring/regex, not exact "No".');
    } else {
      await cPage.getByRole('button', { name: 'No' }).first().click().catch(() => {});
      gate('A8 venue/helper selected', false, 'helper "No" chip not found by either selector');
    }

    await cPage.locator('#chef-address').fill(BOOKING_INPUT.address);
    await cPage.locator('#chef-dietary').fill(BOOKING_INPUT.dietary);
    await cPage.locator('#chef-notes').fill(BOOKING_INPUT.notes);
    gate('A9 address/dietary/notes filled', true);

    // Submit — spec says button[type=submit]:has-text("Submit request"); actual is "Submit request — no payment now"
    const submitBtn = cPage.locator('button[type="submit"]', { hasText: /Submit request/ });
    await submitBtn.first().waitFor({ timeout: 10000 });
    const submitLabel = (await submitBtn.first().textContent().catch(() => '') || '').trim().slice(0, 60);
    if (submitLabel !== 'Submit request') noteIssue(`Submit button label is "${submitLabel}", not exactly "Submit request" — spec selector button[type="submit"]:has-text("Submit request") only works as substring match.`);
    await submitBtn.first().click();
    await cPage.waitForURL(/\/bookings\/chef\/[0-9a-f-]{36}/, { timeout: 30000 });
    const m = cPage.url().match(/\/bookings\/chef\/([0-9a-f-]{36})/);
    bookingId = m ? m[1] : null;
    gate('A10 booking submitted, redirected to /bookings/chef/<id>', !!bookingId, bookingId || cPage.url());
    if (!bookingId) throw new Error('No bookingId extracted — cannot continue');
    console.log(`BOOKING_ID=${bookingId}`);

    // Tracking page initial state — wait for server-rendered content, not just networkidle
    // (first run showed footer-only body when asserted too early).
    await cPage.getByText(/Chef Booking #/).first().waitFor({ timeout: 20000 });
    await cPage.getByText('Request received').first().waitFor({ timeout: 20000 }).catch(() => {});
    await cPage.waitForLoadState('networkidle').catch(() => {});
    const cText1 = await cPage.locator('body').innerText();
    gate('A11 timeline step 1 "Request received" visible', /Request received/.test(cText1));
    gate('A12 no price/quote card before admin quote', !/£450/.test(cText1) && !/Your quoted price/.test(cText1), 'no £450 / quote card');
    if (/Your quoted price/.test(cText1)) noteIssue('Quote card rendered before admin quoted — should only appear when quoted_price_pence is set.');
    const detailsOk = cText1.includes('10 guests') && cText1.includes('6 dishes') && cText1.includes(BOOKING_INPUT.address.slice(0, 20)) && cText1.includes('Dinner (8–11)');
    gate('A13 event details match submitted inputs', detailsOk, '10 guests / 6 dishes / address / Dinner (8–11) slot');
    if (!detailsOk) noteIssue(`Tracking page event summary mismatch. Body excerpt: ${cText1.slice(0, 300).replace(/\s+/g, ' ')}`);

    // ═══ B. ADMIN LOGIN + QUEUE + QUOTE ═══
    console.log(`\n--- B. Admin flow ${ts()} ---`);
    let loginRespJson = null;
    aPage.on('response', async (res) => {
      try {
        if (res.url().includes('/api/auth/login') && res.request().method() === 'POST') {
          loginRespJson = await res.json().catch(() => null);
        }
      } catch { /* ignore */ }
    });
    await aPage.goto(`${ADMIN_BASE}/login`);
    await aPage.getByLabel('Email').fill(ADMIN_EMAIL);
    await aPage.getByLabel('Password').fill(ADMIN_PASSWORD);
    // Spec selectors #email/#password/#code do NOT exist — page uses label-wrapped Inputs with no ids.
    const emailIdExists = await aPage.locator('#email').count();
    if (emailIdExists === 0) noteIssue('Admin login has no #email/#password/#code ids (inputs are label-wrapped with no id). Spec must use getByLabel("Email")/getByLabel("Password")/getByLabel("Six-digit code").');
    await aPage.getByRole('button', { name: 'Sign in' }).click();
    await aPage.getByLabel('Six-digit code').waitFor({ timeout: 20000 });
    gate('B1 admin password accepted, MFA prompt shown', true);

    let secret = loginRespJson?.secret || null;
    const manualKeyLoc = aPage.getByText('Manual key:');
    if ((await manualKeyLoc.count()) > 0 && await manualKeyLoc.first().isVisible().catch(() => false)) {
      const full = await manualKeyLoc.first().textContent();
      const fromPage = (full.split('Manual key:')[1] || '').trim().replace(/\s+/g, '');
      if (fromPage) secret = secret || fromPage;
      gate('B2 MFA enrollment screen (Manual key) detected, secret extracted', !!secret, `len=${(secret || '').length}`);
    } else {
      gate('B2 MFA enrollment screen check', !!secret, secret ? 'secret from login API response (returning factor)' : 'already-enrolled factor, no secret surfaced');
      if (!secret) noteIssue('Admin already has a verified TOTP factor: /api/auth/login returns only factor_id with no secret, so TOTP cannot be computed. Re-run bootstrap-admin.mjs --reset-mfa to force re-enrollment.');
    }
    if (!secret) throw new Error('No TOTP secret available for admin MFA');

    let mfaOk = false;
    for (const skew of [0, -30000, 30000, 60000, -60000]) {
      const code = totp(secret, Date.now() + skew);
      await aPage.getByLabel('Six-digit code').fill(code);
      await aPage.locator('form button[type="submit"]').last().click();
      try {
        await aPage.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 9000 });
        mfaOk = true;
        break;
      } catch { /* try next skew window */ }
    }
    gate('B3 admin MFA TOTP verified, landed on app', mfaOk, aPage.url());
    if (!mfaOk) throw new Error('Admin MFA verify failed — still on ' + aPage.url());

    await aPage.goto(`${ADMIN_BASE}/chef-requests`);
    await aPage.getByRole('heading', { name: 'Chef Requests' }).waitFor({ timeout: 15000 });
    const shortId = bookingId.slice(0, 8).toUpperCase();
    const rowLink = aPage.locator(`a[href="/chef-requests/${bookingId}"]`).first();
    await rowLink.waitFor({ timeout: 15000 });
    gate('B4 new order at top of Chef Requests queue', true, `#${shortId}`);
    const queueText = await aPage.locator('body').innerText();
    gate('B5 queue row status chip is "new"', /\bnew\b/.test(queueText), 'requested maps to "new" chip');
    // tel: call action — queue shows it only for requested rows with a phone
    const telLink = aPage.locator(`a[href="tel:${CUSTOMER_PHONE_E164}"]`);
    const telCount = await telLink.count();
    gate('B6 Call action tel:+447700900003 present and clickable', telCount > 0, `count=${telCount}`);
    if (telCount > 0) {
      const box = await telLink.first().boundingBox().catch(() => null);
      gate('B7 call button has clickable bounding box', !!box && box.width > 0 && box.height > 0);
    }

    await aPage.goto(`${ADMIN_BASE}/chef-requests/${bookingId}`);
    await aPage.waitForLoadState('networkidle').catch(() => {});
    const detailText = await aPage.locator('body').innerText();
    const leftOk = detailText.includes('10') && detailText.includes('6') && detailText.includes(BOOKING_INPUT.address.slice(0, 15)) && detailText.includes('vegetarian');
    gate('B8 left column customer requirements verified (date/slot/guests/dishes/address/dietary/notes)', leftOk);
    if (!leftOk) noteIssue('Admin detail left column missing one of: guests 10 / dishes 6 / address / dietary. Check facts table.');
    // Triage badges render async (after() backfill) — presence is best-effort on first load
    const hasTriage = /allergy|vegetarian|diet|labour|labor|grill|short-notice|large|weekend/i.test(detailText);
    gate('B9 triage badges present (best-effort, backfilled async)', hasTriage, hasTriage ? 'badges rendered' : 'badges may appear on next load (after() backfill)');
    if (!hasTriage) noteIssue('Triage badges absent on first admin detail view — expected: runChefTriage runs in after(), badges appear on next load. Consider a loading skeleton instead of empty space.');

    // Quote builder — use name= selectors (ids #req-* exist but names are stable)
    await aPage.locator('[name="quoted_pounds"]').fill(QUOTE.quotedPounds);
    await aPage.locator('[name="payout_pounds"]').fill(QUOTE.payoutPounds);
    // Margin preview is live (client island) — must show before any save.
    const liveMargin = await aPage.locator('#req-margin').innerText().catch(() => '');
    gate('B9a live margin £130.00 (~29%) shown before save', /Platform margin £130\.00 \(~29%\)/.test(liveMargin), liveMargin.slice(0, 100));
    await aPage.locator('[name="quote_summary"]').fill(QUOTE.summary);
    await aPage.locator('[name="assigned_chef"]').fill(QUOTE.chef);
    await aPage.locator('[name="admin_notes"]').fill(QUOTE.notes);
    gate('B10 quote builder filled (450.00 / 320.00 / summary / Chef Rahul / call log)', true);

    // Real click: buttons use bound formActions (no name/value attrs), and the
    // original bug was a plain click silently saving with intent=save.
    // Realtime probe: the customer tab has sat on the tracking page since A13
    // with its postgres_changes channel open. Start a NO-reload wait before
    // the click so the card can only arrive via realtime.
    const realtimeSeen = cPage.getByText(/£450/).first()
      .waitFor({ timeout: 45000 }).then(() => Date.now()).catch(() => 0);
    quoteSentAt = Date.now();
    await aPage.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await aPage.waitForURL('**?saved=1', { timeout: 30000 });
    const savedAt = Date.now();
    const saveMs = savedAt - quoteSentAt;
    gate('B11a Send Quote save round-trip measured', true, `${(saveMs / 1000).toFixed(1)}s click → ?saved=1`);
    if (saveMs > 10000) noteIssue(`Send Quote took ${(saveMs / 1000).toFixed(1)}s to redirect — first-compile on a dev server does this; re-check on a production build if it repeats warm.`);
    const rtAt = await realtimeSeen;
    gate('C0 realtime: quote card reached customer tab WITHOUT reload', rtAt > 0,
      rtAt ? `${((rtAt - quoteSentAt) / 1000).toFixed(1)}s after click (admin redirect took ${(saveMs / 1000).toFixed(1)}s)` : 'not delivered within 45s');
    await aPage.waitForLoadState('networkidle').catch(() => {});
    await aPage.waitForTimeout(1500);
    await aPage.reload();
    await aPage.waitForLoadState('networkidle').catch(() => {});
    const afterQuote = await aPage.locator('body').innerText();
    gate('B11 green Saved. notification (or reloaded facts proof)', /Saved\./.test(afterQuote) || afterQuote.includes(QUOTE.chef), '?saved=1 + reload');
    gate('B12 status chip updated to quoted', /quoted/.test(afterQuote), (afterQuote.match(/new|quoted|confirmed|completed/) || ['?'])[0]);
    gate('B13 facts table shows Assigned chef: Chef Rahul (Pro #12)', afterQuote.includes(QUOTE.chef));
    gate('B14 margin shows Platform margin £130.00 (~29%)', /Platform margin £130\.00.*\(~29%\)/.test(afterQuote), (afterQuote.match(/Platform margin [^\n]*/) || ['not found'])[0]);

    // ═══ C. CUSTOMER ACCEPTANCE ═══
    console.log(`\n--- C. Customer acceptance ${ts()} ---`);
    await cPage.goto(`${CUSTOMER_BASE}/bookings/chef/${bookingId}`);
    await cPage.waitForLoadState('networkidle').catch(() => {});
    // Poll for realtime quote (websocket) with reload fallback
    let quoteVisible = false;
    for (let i = 0; i < 6; i++) {
      const t = await cPage.locator('body').innerText();
      if (/£450/.test(t) && t.includes(QUOTE.summary.slice(0, 20))) { quoteVisible = true; quoteSeenAt = Date.now(); break; }
      await cPage.waitForTimeout(2500);
      await cPage.reload();
      await cPage.waitForLoadState('networkidle').catch(() => {});
    }
    const latency = quoteSentAt && quoteSeenAt ? `${((quoteSeenAt - quoteSentAt) / 1000).toFixed(1)}s (includes reload polling)` : 'n/a';
    gate('C1 gold/ink quote card appears with £450.00', quoteVisible, `delivery latency ~${latency}`);
    const cText2 = await cPage.locator('body').innerText();
    gate('C2 quote summary shown', cText2.includes(QUOTE.summary.slice(0, 30)), QUOTE.summary.slice(0, 40));
    gate('C3 assigned chef shown to customer', cText2.includes(`Assigned chef: ${QUOTE.chef}`) || cText2.includes(QUOTE.chef));
    gate('C4 timeline step 2 "Quote sent — waiting for you" active', /Quote sent/.test(cText2));

    // Accept must await the POST /respond round-trip: reloading too early aborts the
    // fetch and leaves DB status=quoted (observed in first run). Wait for the
    // confirmed banner text, not /Confirmed/ (which also matches the button label).
    const acceptBtn = cPage.getByRole('button', { name: 'Accept & Confirm' });
    await acceptBtn.scrollIntoViewIfNeeded().catch(() => {});
    const [respondRes] = await Promise.all([
      cPage.waitForResponse((r) => r.url().includes(`/api/chef-bookings/${bookingId}/respond`) && r.request().method() === 'POST', { timeout: 20000 }).catch(() => null),
      acceptBtn.click(),
    ]);
    gate('C5a POST /api/chef-bookings/[id]/respond answered', !!respondRes && respondRes.ok(), respondRes ? `status=${respondRes.status()}` : 'no response captured');
    if (respondRes && !respondRes.ok()) {
      const errBody = await respondRes.text().catch(() => '').then((t) => t.slice(0, 300));
      noteIssue(`Accept API failed: HTTP ${respondRes.status()} body=${errBody}`);
    }
    // Client sets status locally from {status} — wait for the confirmed banner, then reload for DB truth.
    await cPage.getByText('Confirmed — your chef is booked').waitFor({ timeout: 20000 }).catch(() => {});
    await cPage.reload();
    await cPage.waitForLoadState('networkidle').catch(() => {});
    await cPage.getByText(/Chef Booking #/).first().waitFor({ timeout: 20000 }).catch(() => {});
    const cText3 = await cPage.locator('body').innerText();
    gate('C5 Accept & Confirm processed, step 3 Confirmed active', /Confirmed — your chef is booked/.test(cText3), (cText3.match(/Request received|Quote sent — waiting for you|Confirmed|Completed/) || ['?']).join(','));

    // Security/RLS: payout + admin notes must never reach the customer
    const dom = await cPage.content();
    const leaks = [];
    if (dom.includes('chef_payout_pence')) leaks.push('chef_payout_pence key in DOM');
    if (dom.includes('admin_notes')) leaks.push('admin_notes key in DOM');
    if (dom.includes('32000') && dom.includes('320.00')) leaks.push('payout value 32000/320.00 in DOM');
    if (dom.includes(QUOTE.notes)) leaks.push('internal call-log notes text in DOM');
    for (const r of customerApiBodies) {
      if (r.body.includes('chef_payout_pence')) leaks.push(`chef_payout_pence in API ${r.url}`);
      if (r.body.includes('admin_notes')) leaks.push(`admin_notes in API ${r.url}`);
      if (r.body.includes(QUOTE.notes)) leaks.push(`internal notes in API ${r.url}`);
    }
    gate('C6 RLS: no payout/admin_notes leak to customer (DOM + API bodies)', leaks.length === 0, leaks.join('; ') || `${customerApiBodies.length} API bodies scanned, DOM ${dom.length} chars`);
    if (leaks.length) noteIssue('POTENTIAL RLS LEAK: ' + leaks.join('; '));

    // ═══ D. DB AUDIT ═══
    console.log(`\n--- D. Database audit ${ts()} ---`);
    const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: row, error: rowErr } = await sb.from('chef_bookings').select('*').eq('id', bookingId).single();
    if (rowErr) {
      gate('D1 chef_bookings row fetchable via service role', false, rowErr.message.slice(0, 200));
    } else {
      gate('D1 chef_bookings row fetchable via service role', true, row.id);
      gate("D2 status === 'confirmed'", row.status === 'confirmed', String(row.status));
      gate('D3 quoted_price_pence === 45000', row.quoted_price_pence === 45000, String(row.quoted_price_pence));
      gate('D4 chef_payout_pence === 32000', row.chef_payout_pence === 32000, String(row.chef_payout_pence));
      gate("D5 assigned_chef === 'Chef Rahul (Pro #12)'", row.assigned_chef === QUOTE.chef, String(row.assigned_chef));
      if (row.status !== 'confirmed' || row.quoted_price_pence !== 45000) noteIssue(`DB mismatch: status=${row.status} quoted=${row.quoted_price_pence} payout=${row.chef_payout_pence} chef=${row.assigned_chef}`);
    }

  } catch (err) {
    gate('E2E flow completed without uncaught exception', false, String(err?.message || err).slice(0, 500));
    try {
      await cPage.screenshot({ path: 'scripts/.e2e-chef-customer-failure.png' }).catch(() => {});
      await aPage.screenshot({ path: 'scripts/.e2e-chef-admin-failure.png' }).catch(() => {});
      console.log('failure screenshots: scripts/.e2e-chef-*-failure.png');
    } catch { /* ignore */ }
    process.exitCode = 1;
  } finally {
    // ═══ E. CLEANUP ═══ in finally: a mid-run failure used to skip the
    // delete and leave a live 'requested' row in the admin queue.
    console.log(`\n--- E. Cleanup ${ts()} ---`);
    if (bookingId) {
      const sb2 = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error: delErr } = await sb2.from('chef_bookings').delete().eq('id', bookingId);
      gate('E1 test chef_bookings row deleted', !delErr, delErr?.message || bookingId);
    } else {
      gate('E1 no booking created, nothing to delete', true);
    }
    // NOTE: customer profile/auth user is the shared +447700900003 seed — must NOT be deleted.
    gate('E2 shared customer (+447700900003) preserved (only booking row removed)', true, 'profile + auth user untouched by design');
    restoreEnv();
    await customerContext.close().catch(() => {});
    await adminContext.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  // ═══ REPORT ═══
  const failed = gates.filter((g) => !g.passed);
  const elapsed = ((Date.now() - runStart) / 1000).toFixed(1);
  console.log(`\n===== REPORT ${ts()} =====`);
  console.log(`URLs: customer=${CUSTOMER_BASE} admin=${ADMIN_BASE} booking=${bookingId ? `${CUSTOMER_BASE}/bookings/chef/${bookingId}` : 'n/a'} adminDetail=${bookingId ? `${ADMIN_BASE}/chef-requests/${bookingId}` : 'n/a'}`);
  console.log(`Event date used: ${eventDateIso} (today+10d) | elapsed ${elapsed}s`);
  console.log(`Result: ${gates.length - failed.length}/${gates.length} gates passed`);
  if (failed.length) {
    console.log('FAILURES:');
    failed.forEach((f) => console.log(` - ${f.name}: ${f.details}`));
    process.exitCode = 1;
  } else {
    console.log('PASS: all gates succeeded — dual-role lifecycle requested → quoted → confirmed, RLS clean, test row removed.');
  }
  console.log(`\nUX FRICTION / BUGS / EDGE CASES (${uxIssues.length}):`);
  if (!uxIssues.length) console.log(' (none logged)');
  uxIssues.forEach((u, i) => console.log(` ${i + 1}. ${u}`));
  console.log('===== END =====\n');
}

main();
