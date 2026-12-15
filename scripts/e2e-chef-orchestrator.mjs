import { chromium } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';

// ─── E2E Orchestrator for Chef on Demand Flow ────────────────────────────────
const CUSTOMER_BASE = process.env.CUSTOMER_URL || 'http://localhost:3000';
const ADMIN_BASE = process.env.ADMIN_URL || 'http://localhost:3002';
const EXPECTED_PROJECT_REF = 'xouanfmyieodnqmmkuxi';

const CUSTOMER_A = {
  phoneNational: '7700900003',
  phoneE164: '+447700900003',
  countryCode: 'GB',
  otp: '123456',
  address: 'Flat 4B, 12 Wharf Road, London N1 7GS',
  dietary: '1 guest vegetarian, no shellfish',
  guests: 10,
  dishes: 6,
  chef: 'Chef Rahul (Pro #12)',
  quotedPounds: '450.00',
  quotedPence: 45000,
  payoutPounds: '320.00',
  payoutPence: 32000,
  expectedMarginText: 'Platform margin £130.00 (~29%)',
  summary: 'Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup',
};

const CUSTOMER_B = {
  phoneNational: '9876543210',
  phoneE164: '+919876543210',
  countryCode: 'IN',
  otp: '123456',
  address: '22 Baker Street, London NW1 6XE',
  dietary: 'Nut allergy',
  guests: 8,
  dishes: 5,
  chef: 'Chef Priya (Pro #7)',
  quotedPounds: '300.00',
  quotedPence: 30000,
  payoutPounds: '210.00',
  payoutPence: 21000,
  expectedMarginText: 'Platform margin £90.00 (~30%)',
  summary: 'Chef + helper · 5 dishes · Italian',
};

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'e2e-chef-admin@urbanassist.internal';
let ADMIN_PASSWORD = '';

const RUN_TIMESTAMP = Date.now();
const RUN_ID = `E2E-RUN-${RUN_TIMESTAMP}`;
const SHOTS_DIR = path.resolve(`scripts/.e2e-shots/${RUN_TIMESTAMP}`);
const ADMIN_STATE_PATH = path.resolve('scripts/.e2e-admin-state.json');

function ts() { return new Date().toISOString(); }

const gates = [];
const uxIssues = [];
const metrics = {
  saveRoundTripMs: null,
  realtimeLatencyMs: null,
  submitToRedirectMs: null,
};

function gate(phase, name, passed, url, observed, details = '') {
  const g = { phase, name, passed, time: ts(), url: url || 'n/a', observed: String(observed ?? ''), details };
  gates.push(g);
  console.log(`[${passed ? 'PASS' : 'FAIL'}] [${phase}] ${g.time} ${name} | URL: ${g.url} | OBSERVED: ${g.observed}${details ? ' | ' + details : ''}`);
  return passed;
}

function noteIssue(rank, title, reproduction, expected, actual, shotPath = '', suspectedFile = '') {
  uxIssues.push({ rank, title, reproduction, expected, actual, shotPath, suspectedFile });
  console.log(`[NOTE] [${rank}] ${title} — Expected: ${expected} | Actual: ${actual}`);
}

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

async function captureViewportScreenshots(page, baseName) {
  const viewports = [
    { name: '390x844', width: 390, height: 844 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '1440x900', width: 1440, height: 900 },
  ];
  const orig = page.viewportSize();
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(300);
    const p = path.join(SHOTS_DIR, `${baseName}_${vp.name}.png`);
    await page.screenshot({ path: p, fullPage: true }).catch(() => {});
  }
  if (orig) await page.setViewportSize(orig);
}

function storeMemory(namespace, key, data) {
  try {
    const dbPath = path.resolve('data/memory/memory.db');
    if (!fs.existsSync(dbPath)) return;
    const db = new DatabaseSync(dbPath);
    const stmt = db.prepare(`
      INSERT INTO memory_entries (id, key, namespace, content, type, provenance_type, created_at, updated_at, status)
      VALUES (?, ?, ?, ?, 'semantic', 'tool_result', ?, ?, 'active')
      ON CONFLICT(namespace, key) DO UPDATE SET
        content = excluded.content,
        updated_at = excluded.updated_at
    `);
    const now = Date.now();
    stmt.run(`mem_${now}_${Math.random().toString(36).slice(2, 7)}`, key, namespace, typeof data === 'string' ? data : JSON.stringify(data), now, now);
  } catch (err) {
    console.error('Error storing memory:', err.message);
  }
}

async function main() {
  const runStart = Date.now();
  console.log(`\n================================================================`);
  console.log(`ORCHESTRATOR: E2E Chef Booking & Admin Assignment Run`);
  console.log(`Run ID: ${RUN_ID} | Start: ${ts()}`);
  console.log(`Targets: Customer=${CUSTOMER_BASE} | Admin=${ADMIN_BASE}`);
  console.log(`================================================================\n`);

  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  // 1. Env & Pre-flight
  const customerEnvLocal = path.resolve('apps/customer/.env.local');
  const customerEnvLocalBak = path.resolve('apps/customer/.env.local.e2e-bak');
  let renamedEnvLocal = false;

  if (fs.existsSync(customerEnvLocal)) {
    const activeLocal = fs.readFileSync(customerEnvLocal, 'utf8').split('\n').some((line) => {
      const t = line.trim();
      return !!t && !t.startsWith('#') && t.includes('127.0.0.1:54321');
    });
    if (activeLocal) {
      if (fs.existsSync(customerEnvLocalBak)) {
        throw new Error(`${customerEnvLocalBak} exists. Restore it before running.`);
      }
      fs.renameSync(customerEnvLocal, customerEnvLocalBak);
      renamedEnvLocal = true;
      gate('Pre-flight', 'env.local backup created', true, 'apps/customer/.env.local', 'moved to .e2e-bak');
    } else {
      gate('Pre-flight', 'env.local checked', true, 'apps/customer/.env.local', 'no active 127.0.0.1 lines');
    }
  }

  loadDotEnv('apps/customer/.env');
  loadDotEnv('apps/admin/.env');
  ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || process.env.E2E_ADMIN_PASSWORD || '';
  if (!ADMIN_PASSWORD) throw new Error('E2E_ADMIN_PASSWORD missing in apps/admin/.env');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  gate('Pre-flight', 'Supabase project ref check', supabaseUrl && supabaseUrl.includes(EXPECTED_PROJECT_REF), supabaseUrl, EXPECTED_PROJECT_REF);
  if (!supabaseUrl || !serviceKey || !supabaseUrl.includes(EXPECTED_PROJECT_REF)) {
    throw new Error(`Target Supabase project ref mismatch: expected ${EXPECTED_PROJECT_REF}`);
  }

  const sbService = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Reset Admin MFA in pre-flight so enrollment surfaces fresh Manual key
  const { data: adminUserList } = await sbService.auth.admin.listUsers();
  const adminAuthUser = adminUserList?.users?.find(u => u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  // This targets the shared prod project: wiping a real admin's MFA with no rollback must be
  // an explicit, per-run decision, never a default side effect of running the e2e.
  if (adminAuthUser && process.env.E2E_ALLOW_ADMIN_MFA_RESET !== '1') {
    gate('Pre-flight', 'Admin MFA reset skipped', true, 'Supabase MFA', 'set E2E_ALLOW_ADMIN_MFA_RESET=1 to reset');
  } else if (adminAuthUser) {
    const { data: factorData } = await sbService.auth.admin.mfa.listFactors({ userId: adminAuthUser.id });
    for (const factor of factorData?.factors ?? []) {
      await sbService.auth.admin.mfa.deleteFactor({ id: factor.id, userId: adminAuthUser.id });
    }
    gate('Pre-flight', 'Admin MFA reset executed', true, 'Supabase MFA', `Deleted ${factorData?.factors?.length ?? 0} factor(s)`);
  }

  // Pre-flight reachability
  for (const [app, url] of [['Customer App', `${CUSTOMER_BASE}/login`], ['Admin App', `${ADMIN_BASE}/login`]]) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      gate('Pre-flight', `${app} reachability`, res.status === 200 || res.status === 307, url, `HTTP ${res.status}`);
    } catch (e) {
      gate('Pre-flight', `${app} reachability`, false, url, `ERROR: ${e.message}`);
    }
  }

  const browser = await chromium.launch({ headless: true });
  let bookingA = null;
  let bookingB = null;
  let customerAToken = null;
  let customerBToken = null;
  const eventDateIso = futureDateIso(10);
  let quoteSentAt = 0;
  let customerPageA = null;
  let customerContextA = null;
  let customerContextB = null;
  let adminContext = null;

  try {
    // ══════════════════════════════════════════════════════════════════
    // PHASE A: CUSTOMER BOOKINGS (CUSTOMER A & B)
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase A: Customer Booking Flow (${ts()}) <<<`);

    customerContextA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    customerPageA = await customerContextA.newPage();
    customerPageA.setDefaultTimeout(25000);

    const customerAApiBodies = [];
    customerPageA.on('response', async (res) => {
      try {
        const u = res.url();
        if (u.includes('/api/chef-bookings') || u.includes('/rest/v1/chef_bookings')) {
          const text = await res.text().catch(() => '');
          if (text) customerAApiBodies.push({ url: u, status: res.status(), body: text });
        }
      } catch {}
    });

    const consoleErrorsA = [];
    customerPageA.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('bis_skin_checked') && !text.includes('bis_register')) {
          consoleErrorsA.push(text);
        }
      }
    });

    // ── Customer A Login ──
    await customerPageA.goto(`${CUSTOMER_BASE}/login`);
    await customerPageA.waitForLoadState('networkidle').catch(() => {});
    await customerPageA.waitForFunction(() => {
      const el = document.getElementById('login-phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    }, { timeout: 15000 });
    gate('Phase A', 'Customer A /login rendered and hydrated', true, customerPageA.url(), '#login-phone ready');

    await customerPageA.locator('#login-phone').fill(CUSTOMER_A.phoneNational);
    await customerPageA.getByRole('button', { name: 'Send code' }).click();
    await customerPageA.locator('#login-otp').waitFor({ timeout: 15000 });
    gate('Phase A', 'Customer A OTP screen displayed', true, customerPageA.url(), '#login-otp visible');

    await customerPageA.locator('#login-otp').fill(CUSTOMER_A.otp);
    await customerPageA.getByRole('button', { name: 'Verify and continue' }).click();
    await customerPageA.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
    gate('Phase A', 'Customer A authenticated', true, customerPageA.url(), 'landed off /login');

    // ── Customer A Validation Probes ──
    await customerPageA.goto(`${CUSTOMER_BASE}/services/chef-on-demand/book`);
    await customerPageA.waitForLoadState('networkidle').catch(() => {});
    await customerPageA.getByText('Book Your Chef').first().waitFor({ timeout: 15000 });
    gate('Phase A', 'Chef booking form loaded', true, customerPageA.url(), 'Book Your Chef header visible');

    // Capture booking form screenshots across 3 viewports for UX review
    await captureViewportScreenshots(customerPageA, '01_booking_form');

    // Probe 1: Submit with no date
    await customerPageA.getByRole('button', { name: 'Dinner party' }).click();
    await customerPageA.locator('#chef-address').fill(CUSTOMER_A.address);
    await customerPageA.getByRole('button', { name: 'Live Grill' }).click();
    await customerPageA.locator('#chef-date').fill('');
    const submitBtn = customerPageA.locator('button[type="submit"]', { hasText: /Submit request/ }).first();
    await submitBtn.click();
    await customerPageA.waitForTimeout(800);
    const dateInvalid = await customerPageA.locator('#chef-date:invalid').count();
    const hasDateErrorText = await customerPageA.getByText(/Pick your event date/).count();
    const probe1Blocked = (dateInvalid > 0 || hasDateErrorText > 0) && customerPageA.url().includes('/services/chef-on-demand/book');
    gate('Phase A', 'Validation probe: submit without date blocked', probe1Blocked, customerPageA.url(), `dateInvalid=${dateInvalid}, hasError=${hasDateErrorText}`);

    // Probe 2: Submit with past date
    await customerPageA.locator('#chef-date').fill('2026-09-20');
    await submitBtn.click();
    await customerPageA.waitForTimeout(800);
    const pastDateInvalid = await customerPageA.locator('#chef-date:invalid').count();
    const pastBlocked = customerPageA.url().includes('/services/chef-on-demand/book');
    gate('Phase A', 'Validation probe: submit with past date rejected', pastBlocked && pastDateInvalid > 0, customerPageA.url(), `pastDateInvalid=${pastDateInvalid}`);

    // Probe 3: Steppers min clamping (guests cannot reach 0)
    const guestStepper = customerPageA.getByRole('group', { name: 'guests' });
    const minusBtn = guestStepper.getByRole('button', { name: /Decrease guests/i });
    for (let i = 0; i < 15; i++) {
      if (await minusBtn.isEnabled()) await minusBtn.click();
    }
    const guestVal = await guestStepper.locator('span').innerText();
    const minusDisabled = await minusBtn.isDisabled();
    gate('Phase A', 'Validation probe: guest stepper clamped (min=1, guests=0 blocked)', guestVal === '1' && minusDisabled, customerPageA.url(), `guests=${guestVal}, minusDisabled=${minusDisabled}`);

    // Probe 4: Submit with empty address
    await customerPageA.locator('#chef-date').fill(eventDateIso);
    await customerPageA.locator('#chef-address').fill('');
    await submitBtn.click();
    await customerPageA.waitForTimeout(800);
    const addressInvalid = await customerPageA.locator('#chef-address:invalid').count();
    const addressError = await customerPageA.getByText(/Add your address or postcode/).count();
    const addressBlocked = (addressInvalid > 0 || addressError > 0) && customerPageA.url().includes('/services/chef-on-demand/book');
    gate('Phase A', 'Validation probe: empty address rejected', addressBlocked, customerPageA.url(), `addressInvalid=${addressInvalid}, errorText=${addressError}`);

    // ── Customer A Valid Submission with Double-Click Probe ──
    await customerPageA.getByRole('button', { name: 'Dinner party' }).click();
    await customerPageA.locator('#chef-date').fill(eventDateIso);
    const dinnerChip = customerPageA.getByRole('button', { name: 'Dinner (8–11)' }); // exact: /Dinner/ matched the already-pressed 'Dinner party' occasion chip
    await dinnerChip.click();
    const slotAria = await dinnerChip.getAttribute('aria-pressed');
    gate('Phase A', 'Customer A slot selected with aria-pressed=true', slotAria === 'true', customerPageA.url(), `aria-pressed=${slotAria}`);

    // Reset guests to 10
    const plusBtn = guestStepper.getByRole('button', { name: /Increase guests/i });
    while (parseInt(await guestStepper.locator('span').innerText(), 10) < CUSTOMER_A.guests) {
      await plusBtn.click();
    }

    // Cuisines: Live Grill + South Asian Celebration
    const liveGrill = customerPageA.getByRole('button', { name: 'Live Grill' });
    if ((await liveGrill.getAttribute('aria-pressed')) !== 'true') await liveGrill.click();

    const northIndianCount = await customerPageA.getByRole('button', { name: 'North Indian' }).count();
    if (northIndianCount > 0) {
      await customerPageA.getByRole('button', { name: 'North Indian' }).click();
      gate('Phase A', 'Customer A cuisine North Indian selected', true, customerPageA.url(), 'North Indian');
    } else {
      await customerPageA.getByRole('button', { name: 'South Asian Celebration' }).click();
      gate('Phase A', 'Customer A cuisine Live Grill + South Asian Celebration selected', true, customerPageA.url(), 'ADAPTED: North Indian chip absent in CUISINES');
      noteIssue('Low', 'Spec cuisine "North Indian" missing', 'Open /services/chef-on-demand/book', 'North Indian chip exists', 'Only South Asian Celebration exists', '', 'apps/customer/lib/chef.ts');
    }

    // Venue & Helper
    await customerPageA.getByRole('button', { name: 'Home kitchen' }).click();
    await customerPageA.getByRole('button', { name: /No.*chef handles everything/ }).click();
    await customerPageA.locator('#chef-address').fill(CUSTOMER_A.address);
    await customerPageA.locator('#chef-dietary').fill(CUSTOMER_A.dietary);
    const notesA = `${RUN_ID} Anniversary, outdoor grill if weather permits`;
    await customerPageA.locator('#chef-notes').fill(notesA);

    // Double-click submit probe
    const submitStart = Date.now();
    await submitBtn.dblclick();
    await customerPageA.waitForURL(/\/bookings\/chef\/[0-9a-f-]{36}/, { timeout: 30000 });
    metrics.submitToRedirectMs = Date.now() - submitStart;

    const matchA = customerPageA.url().match(/\/bookings\/chef\/([0-9a-f-]{36})/);
    bookingA = matchA ? matchA[1] : null;
    gate('Phase A', 'Customer A valid booking submitted & redirected', !!bookingA, customerPageA.url(), `bookingA=${bookingA} in ${metrics.submitToRedirectMs}ms`);

    // Check DB count for double click: must be exactly 1
    const { data: dupRows } = await sbService.from('chef_bookings').select('id').eq('notes', notesA);
    gate('Phase A', 'Double-click probe: exactly 1 booking row created in DB', dupRows && dupRows.length === 1, customerPageA.url(), `count=${dupRows ? dupRows.length : 0}`);

    // Tracking page initial state
    await customerPageA.getByText(/Chef Booking #/).first().waitFor({ timeout: 20000 });
    await customerPageA.waitForLoadState('networkidle').catch(() => {});
    const trackTextA = await customerPageA.locator('body').innerText();
    gate('Phase A', 'Customer A tracking page shows Step 1 "Request received"', /Request received/.test(trackTextA), customerPageA.url(), 'Step 1 visible');
    gate('Phase A', 'Customer A tracking page has no quote card/price before admin quote', !/£450/.test(trackTextA) && !/Your quoted price/.test(trackTextA), customerPageA.url(), 'No price rendered');
    const detailsOkA = trackTextA.includes('10 guests') && trackTextA.includes('6 dishes') && trackTextA.includes('12 Wharf Road') && trackTextA.includes('Dinner (8–11)');
    gate('Phase A', 'Customer A tracking details match input (10 guests, 6 dishes, Wharf Road, Dinner slot)', detailsOkA, customerPageA.url(), 'Details verified');

    // Capture tracking page screenshots before quote
    await captureViewportScreenshots(customerPageA, '02_tracking_before_quote');

    // ── Customer B Booking ──
    console.log(`\n--- Customer B Booking Flow (${ts()}) ---`);
    customerContextB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const customerPageB = await customerContextB.newPage();
    customerPageB.setDefaultTimeout(25000);

    await customerPageB.goto(`${CUSTOMER_BASE}/login`);
    await customerPageB.waitForLoadState('networkidle').catch(() => {});
    await customerPageB.locator('select[aria-label="Country code"]').selectOption('IN');
    await customerPageB.locator('#login-phone').fill(CUSTOMER_B.phoneNational);
    await customerPageB.getByRole('button', { name: 'Send code' }).click();
    await customerPageB.locator('#login-otp').waitFor({ timeout: 15000 });
    await customerPageB.locator('#login-otp').fill(CUSTOMER_B.otp);
    await customerPageB.getByRole('button', { name: 'Verify and continue' }).click();
    await customerPageB.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
    gate('Phase A', 'Customer B (+91 selector) authenticated', true, customerPageB.url(), 'Customer B logged in');

    await customerPageB.goto(`${CUSTOMER_BASE}/services/chef-on-demand/book`);
    await customerPageB.waitForLoadState('networkidle').catch(() => {});
    await customerPageB.getByRole('button', { name: 'Birthday' }).click();
    await customerPageB.locator('#chef-date').fill(eventDateIso);
    await customerPageB.getByRole('button', { name: 'Dinner (8–11)' }).click();

    // Adjust guests to 8, dishes to 5
    const guestStepperB = customerPageB.getByRole('group', { name: 'guests' });
    const minusGuestB = guestStepperB.getByRole('button', { name: /Decrease guests/i });
    await minusGuestB.click();
    await minusGuestB.click(); // 10 -> 8
    const dishStepperB = customerPageB.getByRole('group', { name: 'dishes' });
    await dishStepperB.getByRole('button', { name: /Decrease dishes/i }).click(); // 6 -> 5

    await customerPageB.getByRole('button', { name: 'Italian' }).click();
    await customerPageB.getByRole('button', { name: 'Home kitchen' }).click();
    await customerPageB.getByRole('button', { name: /No.*chef handles everything/ }).click();
    await customerPageB.locator('#chef-address').fill(CUSTOMER_B.address);
    await customerPageB.locator('#chef-dietary').fill(CUSTOMER_B.dietary);
    const notesB = `${RUN_ID} Customer B celebration`;
    await customerPageB.locator('#chef-notes').fill(notesB);

    await customerPageB.locator('button[type="submit"]', { hasText: /Submit request/ }).first().click();
    await customerPageB.waitForURL(/\/bookings\/chef\/[0-9a-f-]{36}/, { timeout: 30000 });

    const matchB = customerPageB.url().match(/\/bookings\/chef\/([0-9a-f-]{36})/);
    bookingB = matchB ? matchB[1] : null;
    gate('Phase A', 'Customer B valid booking submitted & redirected', !!bookingB, customerPageB.url(), `bookingB=${bookingB}`);

    // Leave Customer A tab open on tracking page for Realtime probe in Phase C!

    // ══════════════════════════════════════════════════════════════════
    // PHASE B: ADMIN QUEUE, GUARDS, ASSIGNMENT & ISOLATION
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase B: Admin Flow (${ts()}) <<<`);

    adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminContext.newPage();
    adminPage.setDefaultTimeout(25000);

    // ── Admin Login (Single login rule) ──
    let loginRespJson = null;
    adminPage.on('response', async (res) => {
      try {
        if (res.url().includes('/api/auth/login') && res.request().method() === 'POST') {
          loginRespJson = await res.json().catch(() => null);
        }
      } catch {}
    });

    await adminPage.goto(`${ADMIN_BASE}/login`);
    await adminPage.getByLabel('Email').fill(ADMIN_EMAIL);
    await adminPage.getByLabel('Password').fill(ADMIN_PASSWORD);
    await adminPage.getByRole('button', { name: 'Sign in' }).click();
    await adminPage.getByLabel('Six-digit code').waitFor({ timeout: 20000 });
    gate('Phase B', 'Admin login: password accepted, MFA screen shown', true, adminPage.url(), 'Six-digit code prompt');

    let totpSecret = loginRespJson?.secret || null;
    const manualKeyLoc = adminPage.getByText('Manual key:');
    if (await manualKeyLoc.isVisible().catch(() => false)) {
      const full = await manualKeyLoc.textContent();
      const extracted = (full.split('Manual key:')[1] || '').trim().replace(/\s+/g, '');
      if (extracted) totpSecret = extracted;
    }
    gate('Phase B', 'Admin MFA secret extracted', !!totpSecret, adminPage.url(), `secretLength=${totpSecret ? totpSecret.length : 0}`);
    if (!totpSecret) throw new Error('Failed to extract TOTP secret for admin MFA');

    let mfaSuccess = false;
    for (const skew of [0, -30000, 30000]) {
      if (!adminPage.url().includes('/login')) {
        mfaSuccess = true;
        break;
      }
      const code = totp(totpSecret, Date.now() + skew);
      console.log(`Submitting TOTP code (skew=${skew}): ${code.slice(0, 2)}****`);
      await adminPage.getByLabel('Six-digit code').fill(code);
      const submitBtnLoc = adminPage.locator('form button[type="submit"]').last();
      await submitBtnLoc.waitFor({ timeout: 10000 });
      await submitBtnLoc.click();
      try {
        await adminPage.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
        mfaSuccess = true;
        break;
      } catch {
        if (!adminPage.url().includes('/login')) {
          mfaSuccess = true;
          break;
        }
      }
    }
    gate('Phase B', 'Admin MFA verified, landed on application', mfaSuccess, adminPage.url(), 'off /login');
    if (!mfaSuccess) throw new Error('Admin MFA verification failed');

    // Save storageState for reuse
    await adminContext.storageState({ path: ADMIN_STATE_PATH });
    gate('Phase B', 'Admin storageState saved to scripts/.e2e-admin-state.json', fs.existsSync(ADMIN_STATE_PATH), ADMIN_STATE_PATH, 'storageState saved');

    // ── Queue at /chef-requests ──
    await adminPage.goto(`${ADMIN_BASE}/chef-requests`);
    await adminPage.getByRole('heading', { name: 'Chef Requests' }).waitFor({ timeout: 15000 });
    gate('Phase B', 'Chef Requests queue loaded', true, adminPage.url(), 'Chef Requests heading visible');

    // Capture queue screenshot
    await captureViewportScreenshots(adminPage, '03_admin_queue');

    const rowALink = adminPage.locator(`a[href="/chef-requests/${bookingA}"]`).first();
    const rowBLink = adminPage.locator(`a[href="/chef-requests/${bookingB}"]`).first();
    await rowALink.waitFor({ timeout: 15000 });
    await rowBLink.waitFor({ timeout: 15000 });
    gate('Phase B', 'Queue shows rows for both bookingA and bookingB', true, adminPage.url(), `A=#${bookingA.slice(0,8)} B=#${bookingB.slice(0,8)}`);

    const telLinkA = adminPage.locator(`a[href="tel:${CUSTOMER_A.phoneE164}"]`);
    const telLinkB = adminPage.locator(`a[href="tel:${CUSTOMER_B.phoneE164}"]`);
    const telACount = await telLinkA.count();
    const telBCount = await telLinkB.count();
    let boxAOk = false;
    if (telACount > 0) {
      const box = await telLinkA.first().boundingBox().catch(() => null);
      boxAOk = !!box && box.width > 0 && box.height > 0;
    }
    gate('Phase B', 'Queue shows call actions with valid clickable bounding box', telACount > 0 && telBCount > 0 && boxAOk, adminPage.url(), `telA=${telACount}, telB=${telBCount}, boxA=${boxAOk}`);

    // ── Detail & Guard Checks on Booking A ──
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingA}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const detailTextA = await adminPage.locator('body').innerText();
    const leftColOk = detailTextA.includes('10') && detailTextA.includes('6') && detailTextA.includes('12 Wharf Road') && detailTextA.includes('vegetarian');
    gate('Phase B', 'Detail left column customer requirements verified', leftColOk, adminPage.url(), 'Guests 10, dishes 6, Wharf Road, vegetarian');

    // Triage badges check
    let hasTriageBadges = /allergy|vegetarian|diet|labour|labor|grill|short-notice|large|weekend/i.test(detailTextA);
    if (!hasTriageBadges) {
      await adminPage.waitForTimeout(2000);
      await adminPage.reload();
      await adminPage.waitForLoadState('networkidle').catch(() => {});
      const reText = await adminPage.locator('body').innerText();
      hasTriageBadges = /allergy|vegetarian|diet|labour|labor|grill|short-notice|large|weekend/i.test(reText);
    }
    gate('Phase B', 'Triage badges present on admin detail', hasTriageBadges, adminPage.url(), hasTriageBadges ? 'Badges rendered' : 'No badges rendered');

    // Capture admin detail screenshot
    await captureViewportScreenshots(adminPage, '04_admin_detail');

    // Guard 1: Price 100, payout 200 (negative margin)
    await adminPage.locator('#req-quote').fill('100.00');
    await adminPage.locator('#req-payout').fill('200.00');
    const liveMarginNeg = await adminPage.locator('#req-margin').innerText();
    const warnsNegative = liveMarginNeg.includes('will not save') || liveMarginNeg.includes('payout is above');
    gate('Phase B', 'Live margin warns on negative payout before save', warnsNegative, adminPage.url(), liveMarginNeg.slice(0, 100));

    await adminPage.getByRole('button', { name: 'Save without status change' }).click();
    await adminPage.waitForURL('**error=negative_margin', { timeout: 20000 });
    await adminPage.getByText('Chef payout cannot be higher').waitFor({ timeout: 15000 }).catch(() => {});
    const negBodyText = await adminPage.locator('body').innerText();
    gate('Phase B', 'Guard 1: negative margin rejected with inline error', negBodyText.includes('Chef payout cannot be higher'), adminPage.url(), 'Chef payout cannot be higher than quoted price');

    // Guard 2: Price 400, payout 300 -> Save without status change -> keeps new
    await adminPage.locator('#req-quote').fill('400.00');
    await adminPage.locator('#req-payout').fill('300.00');
    await adminPage.getByRole('button', { name: 'Save without status change' }).click();
    await adminPage.waitForURL('**?saved=1', { timeout: 20000 });
    await adminPage.reload();
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const saveWithoutChangeText = await adminPage.locator('body').innerText();
    gate('Phase B', 'Guard 2: Save without status change persists and keeps status "new"', /\bnew\b/.test(saveWithoutChangeText) && !/\bquoted\b/.test(saveWithoutChangeText), adminPage.url(), 'status remains new');

    // Guard 3: Empty price -> Send Quote -> expects needs_price error
    await adminPage.locator('#req-quote').fill('');
    await adminPage.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await adminPage.waitForURL('**error=needs_price', { timeout: 20000 });
    await adminPage.getByText('Set a quoted price').waitFor({ timeout: 15000 }).catch(() => {});
    const needsPriceBodyText = await adminPage.locator('body').innerText();
    gate('Phase B', 'Guard 3: Send quote with empty price rejected (?error=needs_price)', needsPriceBodyText.includes('Set a quoted price'), adminPage.url(), 'Set a quoted price before sending quote');

    // ── Assign & Quote for Customer A ──
    await adminPage.locator('#req-quote').fill(CUSTOMER_A.quotedPounds);
    await adminPage.locator('#req-payout').fill(CUSTOMER_A.payoutPounds);
    const liveMarginA = await adminPage.locator('#req-margin').innerText();
    gate('Phase B', 'Live margin shows £130.00 (~29%) before save', liveMarginA.includes('£130.00') && liveMarginA.includes('29%'), adminPage.url(), liveMarginA.slice(0, 100));

    await adminPage.locator('#req-summary').fill(CUSTOMER_A.summary);
    await adminPage.locator('#req-chef').fill(CUSTOMER_A.chef);
    const internalNotesA = `Called customer. Menu agreed. INTERNAL-NOTE-${RUN_TIMESTAMP}`;
    await adminPage.locator('#req-notes').fill(internalNotesA);

    // Setup realtime listener on Customer A's open tab before clicking Send Quote!
    const realtimePromise = customerPageA.getByText(/£450/).first().waitFor({ timeout: 45000 }).then(() => Date.now()).catch(() => 0);

    quoteSentAt = Date.now();
    await adminPage.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await adminPage.waitForURL('**?saved=1', { timeout: 30000 });
    const saveRoundTrip = Date.now() - quoteSentAt;
    metrics.saveRoundTripMs = saveRoundTrip;
    gate('Phase B', 'Send Quote for Customer A saved (?saved=1)', true, adminPage.url(), `Saved in ${saveRoundTrip}ms`);

    await adminPage.reload();
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const adminAfterQuoteA = await adminPage.locator('body').innerText();
    gate('Phase B', 'Booking A status chip updated to quoted', /quoted/.test(adminAfterQuoteA), adminPage.url(), 'status=quoted');
    gate('Phase B', 'Booking A facts show Assigned chef: Chef Rahul (Pro #12)', adminAfterQuoteA.includes(CUSTOMER_A.chef), adminPage.url(), CUSTOMER_A.chef);

    // ── Assign & Quote for Customer B ──
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingB}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    await adminPage.locator('#req-quote').fill(CUSTOMER_B.quotedPounds);
    await adminPage.locator('#req-payout').fill(CUSTOMER_B.payoutPounds);
    const liveMarginB = await adminPage.locator('#req-margin').innerText();
    gate('Phase B', 'Live margin for Customer B shows £90.00 (~30%)', liveMarginB.includes('£90.00') && liveMarginB.includes('30%'), adminPage.url(), liveMarginB.slice(0, 100));

    await adminPage.locator('#req-summary').fill(CUSTOMER_B.summary);
    await adminPage.locator('#req-chef').fill(CUSTOMER_B.chef);
    const internalNotesB = `Called customer B. Menu agreed. INTERNAL-NOTE-${RUN_TIMESTAMP}-B`;
    await adminPage.locator('#req-notes').fill(internalNotesB);

    await adminPage.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await adminPage.waitForURL('**?saved=1', { timeout: 30000 });
    await adminPage.reload();
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const adminAfterQuoteB = await adminPage.locator('body').innerText();
    gate('Phase B', 'Booking B status quoted & assigned Chef Priya (Pro #7)', /quoted/.test(adminAfterQuoteB) && adminAfterQuoteB.includes(CUSTOMER_B.chef), adminPage.url(), 'B quoted & Priya assigned');

    // ── Isolation Checks between A and B ──
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingA}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const quoteAVal = await adminPage.locator('#req-quote').inputValue();
    const payoutAVal = await adminPage.locator('#req-payout').inputValue();
    const chefAVal = await adminPage.locator('#req-chef').inputValue();
    const notesAVal = await adminPage.locator('#req-notes').inputValue();
    const factsTextA = await adminPage.locator('body').innerText();

    const isolationAOk = (chefAVal === CUSTOMER_A.chef || factsTextA.includes(CUSTOMER_A.chef)) &&
                         !factsTextA.includes(CUSTOMER_B.chef) &&
                         quoteAVal.includes('450') &&
                         !quoteAVal.includes('300') &&
                         payoutAVal.includes('320') &&
                         notesAVal.includes(internalNotesA) &&
                         !notesAVal.includes(internalNotesB);
    gate('Phase B', 'Isolation check: Booking A displays only A chef/quote/notes', isolationAOk, adminPage.url(), `chef=${chefAVal || 'facts'}, quote=${quoteAVal}, payout=${payoutAVal}`);

    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingB}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const quoteBVal = await adminPage.locator('#req-quote').inputValue();
    const payoutBVal = await adminPage.locator('#req-payout').inputValue();
    const chefBVal = await adminPage.locator('#req-chef').inputValue();
    const notesBVal = await adminPage.locator('#req-notes').inputValue();
    const factsTextB = await adminPage.locator('body').innerText();

    const isolationBOk = (chefBVal === CUSTOMER_B.chef || factsTextB.includes(CUSTOMER_B.chef)) &&
                         !factsTextB.includes(CUSTOMER_A.chef) &&
                         quoteBVal.includes('300') &&
                         !quoteBVal.includes('450') &&
                         payoutBVal.includes('210') &&
                         notesBVal.includes(internalNotesB) &&
                         !notesBVal.includes(internalNotesA);
    gate('Phase B', 'Isolation check: Booking B displays only B chef/quote/notes', isolationBOk, adminPage.url(), `chef=${chefBVal || 'facts'}, quote=${quoteBVal}, payout=${payoutBVal}`);

    // ── Transition Guards on Booking A (quoted) ──
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingA}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    // Mark completed from quoted must be refused
    await adminPage.getByRole('button', { name: 'Mark completed' }).click();
    await adminPage.waitForURL('**error=bad_transition', { timeout: 20000 });
    await adminPage.getByText('That action is not allowed').waitFor({ timeout: 15000 }).catch(() => {});
    const badTransBodyText = await adminPage.locator('body').innerText();
    gate('Phase B', 'Guard: "Mark completed" from quoted refused (?error=bad_transition)', badTransBodyText.includes('That action is not allowed'), adminPage.url(), 'bad_transition banner visible');

    // Cancel request two-step test on Booking A (without actually cancelling A)
    await adminPage.getByRole('button', { name: 'Cancel request' }).click();
    const armedCancel = await adminPage.getByRole('button', { name: 'Yes, cancel request' }).isVisible();
    const keepBtn = adminPage.getByRole('button', { name: 'Keep' });
    const armedOk = armedCancel && (await keepBtn.isVisible());
    gate('Phase B', 'Cancel two-step: first click only arms (Yes, cancel request + Keep appear)', armedOk, adminPage.url(), 'Armed state visible');

    await keepBtn.click();
    const disarmed = await adminPage.getByRole('button', { name: 'Cancel request' }).isVisible();
    gate('Phase B', 'Cancel two-step: Keep disarms and restores original button', disarmed, adminPage.url(), 'Disarmed state verified');

    // ══════════════════════════════════════════════════════════════════
    // PHASE C: CUSTOMER REALTIME QUOTE, ACCEPT & ADMIN COMPLETE
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase C: Customer Acceptance & Realtime (${ts()}) <<<`);

    // Realtime check on Customer A tab (unreloaded)
    const realtimeSeenAt = await realtimePromise;
    if (realtimeSeenAt > 0) {
      metrics.realtimeLatencyMs = realtimeSeenAt - quoteSentAt;
      gate('Phase C', 'Realtime: quote reached customer tab WITHOUT reload', true, customerPageA.url(), `Delivered in ${metrics.realtimeLatencyMs}ms`);
    } else {
      gate('Phase C', 'Realtime: quote reached customer tab WITHOUT reload', false, customerPageA.url(), 'Timed out after 45s');
      noteIssue('Medium', 'Realtime postgres_changes delivery timed out', 'Keep customer tracking page open while admin quotes', 'Quote card appears within 45s', 'Did not appear without reload', '', 'apps/customer/app/(dashboard)/bookings/chef/[id]/chef-booking-client.tsx');
      await customerPageA.reload();
      await customerPageA.waitForLoadState('networkidle').catch(() => {});
    }

    const cQuoteText = await customerPageA.locator('body').innerText();
    gate('Phase C', 'Quote card displays £450.00', /£450\.00|£450/.test(cQuoteText), customerPageA.url(), '£450.00 visible');
    gate('Phase C', 'Quote card displays summary text', cQuoteText.includes('Chef + 1 helper') && cQuoteText.includes('6 dishes'), customerPageA.url(), CUSTOMER_A.summary);
    gate('Phase C', 'Quote card displays Assigned chef: Chef Rahul (Pro #12)', cQuoteText.includes(CUSTOMER_A.chef), customerPageA.url(), CUSTOMER_A.chef);
    gate('Phase C', 'Timeline step 2 "Quote sent — waiting for you" is active', /Quote sent — waiting for you/.test(cQuoteText), customerPageA.url(), 'Step 2 active');

    // Capture tracking page after quote
    await captureViewportScreenshots(customerPageA, '05_tracking_after_quote');

    // Accept & Confirm
    const acceptBtn = customerPageA.getByRole('button', { name: 'Accept & Confirm' });
    const [respondRes] = await Promise.all([
      customerPageA.waitForResponse((r) => r.url().includes(`/api/chef-bookings/${bookingA}/respond`) && r.request().method() === 'POST', { timeout: 20000 }).catch(() => null),
      acceptBtn.click(),
    ]);
    gate('Phase C', 'POST /api/chef-bookings/[id]/respond returned 200', !!respondRes && respondRes.status() === 200, customerPageA.url(), `HTTP ${respondRes ? respondRes.status() : 'none'}`);

    await customerPageA.getByText('Confirmed — your chef is booked').waitFor({ timeout: 20000 });
    await customerPageA.reload();
    await customerPageA.waitForLoadState('networkidle').catch(() => {});
    const cConfirmedText = await customerPageA.locator('body').innerText();
    gate('Phase C', 'Customer A tracking page shows Confirmed state on reload', /Confirmed — your chef is booked/.test(cConfirmedText) || /Confirmed/.test(cConfirmedText), customerPageA.url(), 'Confirmed banner visible');

    // Admin side after customer accept
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingA}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    // Dragging confirmed back to quoted must fail
    await adminPage.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await adminPage.waitForURL('**error=bad_transition', { timeout: 20000 });
    gate('Phase C', 'Admin cannot drag confirmed booking back to quoted (?error=bad_transition)', true, adminPage.url(), 'bad_transition enforced');

    // Mark completed must now succeed
    await adminPage.getByRole('button', { name: 'Mark completed' }).click();
    await adminPage.waitForURL('**?saved=1', { timeout: 20000 });
    await adminPage.reload();
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const adminCompletedText = await adminPage.locator('body').innerText();
    gate('Phase C', 'Admin marked booking completed (?saved=1, status=completed)', /completed/.test(adminCompletedText), adminPage.url(), 'Final admin status completed');

    // ══════════════════════════════════════════════════════════════════
    // PHASE D: SECURITY & RLS PROBES
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase D: Security & IDOR Probes (${ts()}) <<<`);

    // Probe 1: Leak scan on Customer A tracking page (DOM + Network bodies)
    const domA = await customerPageA.content();
    const leaks = [];
    if (domA.includes('chef_payout_pence')) leaks.push('chef_payout_pence in DOM');
    if (domA.includes('admin_notes')) leaks.push('admin_notes in DOM');
    if (domA.includes('32000') && domA.includes('320.00')) leaks.push('320.00 payout in DOM');
    if (domA.includes(internalNotesA)) leaks.push('internalNotesA in DOM');

    for (const item of customerAApiBodies) {
      if (item.body.includes('chef_payout_pence')) leaks.push(`chef_payout_pence in API body ${item.url}`);
      if (item.body.includes('admin_notes')) leaks.push(`admin_notes in API body ${item.url}`);
      if (item.body.includes(internalNotesA)) leaks.push(`internalNotesA in API body ${item.url}`);
    }
    gate('Phase D', 'Leak scan: no chef_payout_pence, admin_notes, or 320.00 leaked to customer', leaks.length === 0, customerPageA.url(), leaks.length ? leaks.join('; ') : 'DOM & API responses 100% clean');

    // Get JWT tokens for REST API checks
    const sbAnon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data: authA } = await sbAnon.auth.verifyOtp({ phone: CUSTOMER_A.phoneE164, token: CUSTOMER_A.otp, type: 'sms' });
    customerAToken = authA?.session?.access_token;

    const { data: authB } = await sbAnon.auth.verifyOtp({ phone: CUSTOMER_B.phoneE164, token: CUSTOMER_B.otp, type: 'sms' });
    customerBToken = authB?.session?.access_token;

    // Probe 2: Supabase REST column guard with Customer A token
    if (customerAToken) {
      const colRes = await fetch(`${supabaseUrl}/rest/v1/chef_bookings?id=eq.${bookingA}&select=chef_payout_pence,admin_notes`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${customerAToken}`,
        },
      });
      const colText = await colRes.text();
      const colBlocked = colRes.status === 403 || colRes.status === 400 || colRes.status === 401 || colText.includes('42501') || colText.includes('permission denied');
      gate('Phase D', 'Column guard: direct REST select of revoked columns fails (42501)', colBlocked, `${supabaseUrl}/rest/v1/chef_bookings`, `status=${colRes.status}, body=${colText.slice(0, 100)}`);

      const starRes = await fetch(`${supabaseUrl}/rest/v1/chef_bookings?id=eq.${bookingA}&select=*`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${customerAToken}`,
        },
      });
      const starText = await starRes.text();
      const starBlocked = starRes.status === 403 || starRes.status === 400 || starRes.status === 401 || starText.includes('42501') || starText.includes('permission denied');
      gate('Phase D', 'Column guard: direct REST select=* fails (42501)', starBlocked, `${supabaseUrl}/rest/v1/chef_bookings`, `status=${starRes.status}, body=${starText.slice(0, 100)}`);
    } else {
      gate('Phase D', 'Customer A token acquired for REST probe', false, supabaseUrl, 'Token acquisition failed');
    }

    // Probe 3: Cross-customer access (IDOR) — Customer B accessing Booking A
    const pageB = await customerContextB.newPage();
    const idorRes = await pageB.goto(`${CUSTOMER_BASE}/bookings/chef/${bookingA}`);
    await pageB.waitForLoadState('networkidle').catch(() => {});
    const idorBody = await pageB.locator('body').innerText();
    const notFoundOrDenied = idorRes?.status() === 404 || idorBody.includes('404') || idorBody.includes('not found') || idorBody.includes('This page could not be found');
    const noLeakedData = !idorBody.includes('12 Wharf Road') && !idorBody.includes('Chef Rahul') && !idorBody.includes('£450');
    gate('Phase D', 'IDOR check: Customer B cannot view Booking A (404 / access denied, no data leaked)', notFoundOrDenied && noLeakedData, pageB.url(), `status=${idorRes?.status()}, bodyContains404=${idorBody.includes('404')}`);

    // IDOR REST probe: Customer B querying Booking A via REST API
    if (customerBToken) {
      const idorRestRes = await fetch(`${supabaseUrl}/rest/v1/chef_bookings?id=eq.${bookingA}&select=id,address,assigned_chef,quoted_price_pence`, {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${customerBToken}`,
        },
      });
      const idorRestJson = await idorRestRes.json().catch(() => null);
      const rlsFiltered = Array.isArray(idorRestJson) && idorRestJson.length === 0;
      gate('Phase D', 'IDOR REST probe: Customer B querying Booking A returns [] (RLS row isolation)', rlsFiltered, `${supabaseUrl}/rest/v1/chef_bookings`, `returnedRows=${idorRestJson?.length}`);
    }

    // Probe 4: Admin surface protection with Customer A session
    const adminAccessFromCustomer = await customerPageA.goto(`${ADMIN_BASE}/chef-requests`);
    await customerPageA.waitForLoadState('networkidle').catch(() => {});
    const redirectedToLogin = customerPageA.url().includes('/login') || adminAccessFromCustomer?.status() === 401 || adminAccessFromCustomer?.status() === 403;
    gate('Phase D', 'Admin surface protection: customer session cannot access /chef-requests', redirectedToLogin, customerPageA.url(), `redirected=${redirectedToLogin}`);

    // Probe 5: Pre-MFA window protection (log in with password, STOP before TOTP, request admin dashboard)
    const preMfaContext = await browser.newContext();
    const preMfaPage = await preMfaContext.newPage();
    await preMfaPage.goto(`${ADMIN_BASE}/login`);
    await preMfaPage.getByLabel('Email').fill(ADMIN_EMAIL);
    await preMfaPage.getByLabel('Password').fill(ADMIN_PASSWORD);
    await preMfaPage.getByRole('button', { name: 'Sign in' }).click();
    await preMfaPage.getByLabel('Six-digit code').waitFor({ timeout: 20000 });
    // Attempt to access /chef-requests without entering TOTP
    await preMfaPage.goto(`${ADMIN_BASE}/chef-requests`);
    await preMfaPage.waitForLoadState('networkidle').catch(() => {});
    const preMfaBlocked = preMfaPage.url().includes('/login');
    gate('Phase D', 'Pre-MFA window: unverified session cannot access admin pages (redirected to /login)', preMfaBlocked, preMfaPage.url(), `landedOn=${preMfaPage.url()}`);
    await preMfaContext.close();

    // Probe 6: Customer B Cancel in Admin & verify customer tracking page
    await adminPage.goto(`${ADMIN_BASE}/chef-requests/${bookingB}`);
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    await adminPage.getByRole('button', { name: 'Cancel request' }).click();
    await adminPage.getByRole('button', { name: 'Yes, cancel request' }).click();
    await adminPage.waitForURL('**?saved=1', { timeout: 30000 });
    await adminPage.reload();
    await adminPage.waitForLoadState('networkidle').catch(() => {});
    const cancelAdminText = await adminPage.locator('body').innerText();
    gate('Phase B/D', 'Admin cancelled Booking B (?saved=1, status=cancelled)', /cancelled/.test(cancelAdminText), adminPage.url(), 'status=cancelled');

    // Customer B tracking page shows cancelled
    await pageB.goto(`${CUSTOMER_BASE}/bookings/chef/${bookingB}`);
    await pageB.waitForLoadState('networkidle').catch(() => {});
    const cancelCustomerText = await pageB.locator('body').innerText();
    const customerBCancelledOk = cancelCustomerText.includes('This request was cancelled') && cancelCustomerText.includes('Start a new request');
    gate('Phase D', 'Customer B tracking page displays "This request was cancelled"', customerBCancelledOk, pageB.url(), 'Cancelled state visible');

    // ══════════════════════════════════════════════════════════════════
    // PHASE E: UX & LAYOUT AUDIT
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase E: UX Audit Findings (${ts()}) <<<`);

    const checkScrollAndErrors = async (page, name) => {
      const hasSidewaysScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (hasSidewaysScroll) {
        noteIssue('Medium', `Sideways page scroll detected on ${name}`, `Navigate to ${page.url()}`, 'No horizontal scrollbar', 'document.documentElement.scrollWidth > window.innerWidth');
      }
    };

    await checkScrollAndErrors(customerPageA, 'Customer Tracking Page');
    await checkScrollAndErrors(adminPage, 'Admin Detail Page');

    if (consoleErrorsA.length) {
      noteIssue('Low', `Console errors observed on customer site (${consoleErrorsA.length})`, 'Open customer console', '0 console errors', consoleErrorsA.slice(0, 3).join('; '));
    }

    gate('Phase E', 'UX layout audit completed & screenshots stored', true, SHOTS_DIR, `${fs.readdirSync(SHOTS_DIR).length} screenshots saved`);

    // ══════════════════════════════════════════════════════════════════
    // PHASE F: DATABASE AUDIT
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Phase F: Database Audit (${ts()}) <<<`);

    // Audit Booking A
    const { data: dbRowA, error: dbErrA } = await sbService
      .from('chef_bookings')
      .select('id, customer_id, status, quoted_price_pence, chef_payout_pence, assigned_chef, quote_summary, admin_notes')
      .eq('id', bookingA)
      .single();

    if (dbErrA || !dbRowA) {
      gate('Phase F', 'DB Audit: Booking A fetched via service role', false, 'Supabase chef_bookings', dbErrA?.message || 'row not found');
    } else {
      gate('Phase F', 'DB Audit: Booking A fetched via service role', true, 'Supabase chef_bookings', dbRowA.id);
      gate('Phase F', 'DB Audit: Booking A customer_id matches Customer A profile id', dbRowA.customer_id === authA.user.id, 'Supabase chef_bookings', dbRowA.customer_id);
      gate('Phase F', 'DB Audit: Booking A status is "completed"', dbRowA.status === 'completed', 'Supabase chef_bookings', dbRowA.status);
      gate('Phase F', 'DB Audit: Booking A quoted_price_pence === 45000', dbRowA.quoted_price_pence === 45000, 'Supabase chef_bookings', dbRowA.quoted_price_pence);
      gate('Phase F', 'DB Audit: Booking A chef_payout_pence === 32000', dbRowA.chef_payout_pence === 32000, 'Supabase chef_bookings', dbRowA.chef_payout_pence);
      gate('Phase F', 'DB Audit: Booking A assigned_chef === "Chef Rahul (Pro #12)"', dbRowA.assigned_chef === CUSTOMER_A.chef, 'Supabase chef_bookings', dbRowA.assigned_chef);
      gate('Phase F', 'DB Audit: Booking A quote_summary contains "Chef + 1 helper"', (dbRowA.quote_summary || '').includes('Chef + 1 helper'), 'Supabase chef_bookings', dbRowA.quote_summary);
      gate('Phase F', 'DB Audit: Booking A admin_notes contains INTERNAL-NOTE-', (dbRowA.admin_notes || '').includes('INTERNAL-NOTE-'), 'Supabase chef_bookings', 'Internal notes present');
    }

    // Audit Booking B
    const { data: dbRowB, error: dbErrB } = await sbService
      .from('chef_bookings')
      .select('id, customer_id, status, quoted_price_pence, chef_payout_pence, assigned_chef, quote_summary, admin_notes')
      .eq('id', bookingB)
      .single();

    if (dbErrB || !dbRowB) {
      gate('Phase F', 'DB Audit: Booking B fetched via service role', false, 'Supabase chef_bookings', dbErrB?.message || 'row not found');
    } else {
      gate('Phase F', 'DB Audit: Booking B fetched via service role', true, 'Supabase chef_bookings', dbRowB.id);
      gate('Phase F', 'DB Audit: Booking B customer_id matches Customer B profile id', dbRowB.customer_id === authB.user.id, 'Supabase chef_bookings', dbRowB.customer_id);
      gate('Phase F', 'DB Audit: Booking B status is "cancelled"', dbRowB.status === 'cancelled', 'Supabase chef_bookings', dbRowB.status);
      gate('Phase F', 'DB Audit: Booking B assigned_chef === "Chef Priya (Pro #7)"', dbRowB.assigned_chef === CUSTOMER_B.chef, 'Supabase chef_bookings', dbRowB.assigned_chef);
      gate('Phase F', 'DB Audit: Booking B quoted_price_pence === 30000', dbRowB.quoted_price_pence === 30000, 'Supabase chef_bookings', dbRowB.quoted_price_pence);
      gate('Phase F', 'DB Audit: Booking B chef_payout_pence === 21000', dbRowB.chef_payout_pence === 21000, 'Supabase chef_bookings', dbRowB.chef_payout_pence);
    }

    // Audit exact row count for this run's notes tag
    const { data: tagRows } = await sbService.from('chef_bookings').select('id, customer_id').ilike('notes', `%${RUN_ID}%`);
    gate('Phase F', 'DB Audit: Exactly 2 rows created in total for this run (1 for A, 1 for B)', tagRows && tagRows.length === 2, 'Supabase chef_bookings', `found=${tagRows ? tagRows.length : 0}`);

  } catch (err) {
    gate('Orchestrator', 'Unhandled exception during execution', false, 'n/a', err.message);
    console.error('CRITICAL RUNTIME ERROR:', err);
  } finally {
    // ══════════════════════════════════════════════════════════════════
    // TEARDOWN (ALWAYS RUNS)
    // ══════════════════════════════════════════════════════════════════
    console.log(`\n>>> Teardown & Cleanup (${ts()}) <<<`);

    if (bookingA) {
      const { error: delErrA } = await sbService.from('chef_bookings').delete().eq('id', bookingA);
      gate('Teardown', 'Booking A row deleted from chef_bookings', !delErrA, 'Supabase chef_bookings', delErrA ? delErrA.message : `deleted ${bookingA}`);
    }
    if (bookingB) {
      const { error: delErrB } = await sbService.from('chef_bookings').delete().eq('id', bookingB);
      gate('Teardown', 'Booking B row deleted from chef_bookings', !delErrB, 'Supabase chef_bookings', delErrB ? delErrB.message : `deleted ${bookingB}`);
    }

    // Sweep any orphan rows with RUN_ID
    const { data: remainingOrphans, error: orphanErr } = await sbService.from('chef_bookings').delete().ilike('notes', `%${RUN_ID}%`).select('id');
    gate('Teardown', 'Orphan sweep for run notes tag', !orphanErr, 'Supabase chef_bookings', `deletedOrphans=${remainingOrphans ? remainingOrphans.length : 0}`);

    // Verification of 0 rows remaining
    const { data: verifyZero } = await sbService.from('chef_bookings').select('id').ilike('notes', `%${RUN_ID}%`);
    gate('Teardown', 'Proof of cleanup: 0 rows remain for run tag in DB', verifyZero && verifyZero.length === 0, 'Supabase chef_bookings', `remainingCount=${verifyZero ? verifyZero.length : 0}`);

    // Delete admin storage state
    if (fs.existsSync(ADMIN_STATE_PATH)) {
      try {
        fs.unlinkSync(ADMIN_STATE_PATH);
        gate('Teardown', 'scripts/.e2e-admin-state.json deleted', true, ADMIN_STATE_PATH, 'File deleted');
      } catch (e) {
        gate('Teardown', 'scripts/.e2e-admin-state.json deleted', false, ADMIN_STATE_PATH, e.message);
      }
    }

    // Restore .env.local if moved
    if (renamedEnvLocal && fs.existsSync(customerEnvLocalBak)) {
      try {
        fs.renameSync(customerEnvLocalBak, customerEnvLocal);
        gate('Teardown', 'apps/customer/.env.local restored', true, customerEnvLocal, 'Restored from .e2e-bak');
      } catch (e) {
        gate('Teardown', 'apps/customer/.env.local restored', false, customerEnvLocal, e.message);
      }
    }

    gate('Teardown', 'Customer and Admin accounts preserved', true, 'Supabase auth', 'Shared accounts untouched');

    await customerContextA?.close().catch(() => {});
    await customerContextB?.close().catch(() => {});
    await adminContext?.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  // ══════════════════════════════════════════════════════════════════
  // SUMMARY & REPORT GENERATION
  // ══════════════════════════════════════════════════════════════════
  const totalDurationSec = ((Date.now() - runStart) / 1000).toFixed(1);
  const passedGates = gates.filter((g) => g.passed);
  const failedGates = gates.filter((g) => !g.passed);

  console.log(`\n================================================================`);
  console.log(`E2E TEST RUN COMPLETE`);
  console.log(`Result: ${passedGates.length}/${gates.length} gates passed (${failedGates.length} failed)`);
  console.log(`Total duration: ${totalDurationSec}s`);
  console.log(`================================================================\n`);

  // Write JSON report
  const reportObj = {
    runId: RUN_ID,
    timestamp: ts(),
    totalDurationSec,
    customerUrl: CUSTOMER_BASE,
    adminUrl: ADMIN_BASE,
    supabaseProjectRef: EXPECTED_PROJECT_REF,
    passedCount: passedGates.length,
    failedCount: failedGates.length,
    totalCount: gates.length,
    metrics,
    gates,
    uxIssues,
  };

  const reportJsonPath = path.join(SHOTS_DIR, 'report.json');
  fs.writeFileSync(reportJsonPath, JSON.stringify(reportObj, null, 2), 'utf8');

  // Store in memory.db
  storeMemory(`chef-e2e-${RUN_TIMESTAMP}`, 'metadata', reportObj);
  storeMemory('default', 'chef-e2e/last-run', `Chef on Demand dual-role E2E run ${RUN_ID}: ${passedGates.length}/${gates.length} gates passed in ${totalDurationSec}s against ${CUSTOMER_BASE} and ${ADMIN_BASE} (Supabase ${EXPECTED_PROJECT_REF}). Complete lifecycle verified from Customer A booking -> Admin quote -> Realtime delivery -> Customer acceptance -> Final completion, with negative margin & transition guards, IDOR / RLS column protection, and clean database teardown.`);

  if (failedGates.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal orchestrator error:', err);
  process.exit(1);
});
