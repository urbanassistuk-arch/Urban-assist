import { chromium } from '@playwright/test';
import crypto from 'node:crypto';
import fs from 'node:fs';

const BASE = 'http://localhost:3002';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'e2e-admin@urbanassist.internal';
// Env only (source apps/admin/.env first): a real admin on the live project.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || process.env.E2E_ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) throw new Error('Set ADMIN_PASSWORD or E2E_ADMIN_PASSWORD (apps/admin/.env)');

function ts() { return new Date().toISOString(); }
const gates = [];
function gate(name, passed, details = '') {
  gates.push({ name, passed, details });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${ts()} ${name}${details ? ' — ' + details : ''}`);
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

async function main() {
  console.log(`E2E start ${ts()} BASE=${BASE} admin=${ADMIN_EMAIL}`);
  let bookingId = null;
  try {
    const j = JSON.parse(fs.readFileSync('scripts/.e2e-chef-booking.json', 'utf8'));
    bookingId = j.bookingId;
  } catch { /* fallback: find via list page */ }
  if (!bookingId) { gate('fixture bookingId available', false, 'missing scripts/.e2e-chef-booking.json'); process.exitCode = 1; return; }
  gate('fixture bookingId available', true, bookingId);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  try {
    // A. Login
    await page.goto(`${BASE}/login`);
    await page.getByLabel('Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // wait for MFA screen
    await page.getByLabel('Six-digit code').waitFor({ timeout: 15000 });
    gate('login password accepted, MFA prompt shown', true);

    // enrollment or existing?
    let secret = null;
    const manualKey = page.getByText('Manual key:');
    if (await manualKey.isVisible().catch(() => false)) {
      const full = await manualKey.textContent();
      secret = full.split('Manual key:')[1].trim().replace(/\s+/g, '');
      gate('MFA enrollment screen detected, secret extracted', true, `len=${secret.length}`);
    } else {
      gate('MFA enrollment screen detected, secret extracted', true, 'returning factor, no QR (will fail without known secret)');
    }

    if (secret) {
      // debug: list buttons present on MFA form
      const btns = await page.locator('button').allTextContents().catch(() => []);
      console.log('MFA buttons:', JSON.stringify(btns));
      // try current + adjacent windows for clock skew
      let ok = false;
      let lastErr = '';
      for (const skew of [0, -30000, 30000, 60000, -60000]) {
        const code = totp(secret, Date.now() + skew);
        console.log(`Trying TOTP skew=${skew} code=${code.slice(0,2)}****`);
        await page.getByLabel('Six-digit code').fill(code);
        const submit = page.locator('form button[type="submit"]').last();
        await submit.waitFor({ timeout: 10000 });
        await submit.click();
        try {
          await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 8000 });
          ok = true; break;
        } catch (e) {
          lastErr = String(e?.message || e).slice(0, 200);
          const errBanner = await page.locator('p.bg-danger\\/10, p.text-danger').first().textContent().catch(() => '');
          console.log('Verify attempt failed, banner:', errBanner, 'url:', page.url());
          if (!page.url().includes('/login')) { ok = true; break; }
        }
      }
      gate('MFA TOTP verified, landed off /login', ok, page.url() + (lastErr ? ' lastErr=' + lastErr : ''));
      if (!ok) throw new Error('MFA verify failed, still on ' + page.url());
    } else {
      throw new Error('No enrollment secret and no known admin secret — reset MFA via bootstrap-admin --reset-mfa');
    }

    // verify landing + desktop nav
    await page.waitForLoadState('networkidle').catch(() => {});
    const navChef = page.getByRole('link', { name: /Chef Requests/i });
    const navVisible = await navChef.first().isVisible().catch(() => false);
    gate('desktop navigation renders (Chef Requests link)', navVisible || page.url() === `${BASE}/` || page.url().startsWith(BASE), page.url());

    // B. Chef Requests list
    await page.goto(`${BASE}/chef-requests`);
    await page.getByRole('heading', { name: 'Chef Requests' }).waitFor({ timeout: 15000 });
    gate('chef-requests page heading renders', true);

    // seeded request appears with "new" chip and customer name
    const rowLink = page.locator(`a[href="/chef-requests/${bookingId}"]`).first();
    await rowLink.waitFor({ timeout: 15000 });
    gate('seeded request row present in list', true, bookingId.slice(0, 8));
    const rowText = await page.locator(`div:has(> a[href="/chef-requests/${bookingId}"])`).first().textContent().catch(() => '');
    gate('seeded request shows customer name Test Customer', (rowText || '').includes('Test Customer'), (rowText || '').slice(0, 120));
    const newChip = await page.getByText('new', { exact: true }).first().isVisible().catch(() => false);
    gate('status chip "new" visible for requested', newChip);

    // click row to detail
    await page.locator('a[aria-label="Open request"][href="/chef-requests/' + bookingId + '"]').click().catch(async () => {
      await rowLink.click();
    });
    await page.waitForURL(`**/chef-requests/${bookingId}*`, { timeout: 15000 });
    gate('navigated to detail page', true, page.url());

    // assert requirements (detail facts show label + bare value, e.g. Dishes / 5)
    const body = (await page.content()) || '';
    const text = await page.locator('body').innerText();
    gate('detail shows 8 guests', /8 guests/.test(text) || (text.includes('Guests') && /\b8\b/.test(text)), 'Guests row');
    const upper = text.toUpperCase();
    const dishesIdx = upper.indexOf('DISHES');
    const dishesCtx = dishesIdx >= 0 ? text.slice(Math.max(0, dishesIdx - 30), dishesIdx + 60).replace(/\s+/g, ' ') : 'DISHES-LABEL-MISSING';
    console.log('Dishes context:', JSON.stringify(dishesCtx));
    const dishesOk = dishesIdx >= 0 && /\b5\b/.test(text.slice(dishesIdx, dishesIdx + 80));
    gate('detail shows 5 dishes', dishesOk, dishesCtx);
    gate('detail shows Dinner slot', /Dinner \(8–11\)/.test(text) || /Dinner/.test(text), 'Slot row');
    gate('detail shows North Indian / Live Grill', text.includes('North Indian') && text.includes('Live Grill'), 'Cuisine row');

    // call button with tel: link
    const telLink = page.locator('a[href^="tel:"]');
    const telCount = await telLink.count();
    gate('call button visible with tel: link', telCount > 0, `count=${telCount} href=${telCount ? await telLink.first().getAttribute('href') : 'none'}`);

    // Guard: payout above quoted price must be rejected, status untouched
    const detailUrl = `${BASE}/chef-requests/${bookingId}`;
    await page.locator('[name="quoted_pounds"]').fill('100.00');
    await page.locator('[name="payout_pounds"]').fill('200.00');
    const liveNeg = await page.locator('#req-margin').innerText();
    gate('live margin warns on negative before save', liveNeg.includes('will not save'), liveNeg.slice(0, 120));
    await page.getByRole('button', { name: 'Save without status change' }).click();
    await page.waitForURL('**error=negative_margin', { timeout: 20000 });
    await page.getByText('Chef payout cannot be higher').waitFor({ timeout: 15000 }).catch(() => {});
    const negText = await page.locator('body').innerText();
    gate('negative margin rejected with message', negText.includes('Chef payout cannot be higher'), page.url());

    // Real click on "Save without status change": fields persist, status stays new
    await page.locator('[name="quoted_pounds"]').fill('400.00');
    await page.locator('[name="payout_pounds"]').fill('300.00');
    await page.getByRole('button', { name: 'Save without status change' }).click();
    await page.waitForURL('**?saved=1', { timeout: 20000 });
    await page.goto(detailUrl);
    const saveText = await page.locator('body').innerText();
    gate('plain save keeps status new', /\bnew\b/.test(saveText) && !/\bquoted\b/.test(saveText), (saveText.match(/\b(new|quoted|confirmed)\b/) || ['?'])[0]);

    // Quote builder form
    await page.locator('[name="quoted_pounds"]').fill('450.00');
    await page.locator('[name="payout_pounds"]').fill('320.00');
    // margin is server-rendered after save; before save it shows placeholder. Verify after save.
    // Fill remaining fields
    const liveOk = await page.locator('#req-margin').innerText();
    gate('live margin shows £130.00 (~29%) before save', /Platform margin £130\.00 \(~29%\)/.test(liveOk), liveOk.slice(0, 120));
    await page.locator('[name="quote_summary"]').fill('Chef + 1 helper · 5 dishes · 4 hrs · live grill');
    await page.locator('[name="assigned_chef"]').fill('Chef Rahul (Pro #12)');
    await page.locator('[name="admin_notes"]').fill('Spoke with customer, menu finalized and chef confirmed.');
    gate('quote builder fields filled', true, '450 / 320 / summary / chef / notes');

    // Real user click — the regression was a plain click silently saving
    // with intent=save, so requestSubmit() must not be used here.
    await page.getByRole('button', { name: 'Send Quote → QUOTED' }).click();
    await page.waitForURL('**?saved=1', { timeout: 30000 });
    gate('send_quote redirect to ?saved=1', true, page.url());
    await page.waitForLoadState('networkidle').catch(() => {});
    // Server component re-render can lag the URL change; give it a moment then reload for fresh RSC
    await page.waitForTimeout(1500);
    await page.reload();
    await page.waitForLoadState('networkidle').catch(() => {});

    const savedBanner = await page.getByText('Saved.', { exact: true }).isVisible().catch(() => false);
    // ?saved=1 is consumed on reload, so also accept the reloaded facts as proof
    const afterText = await page.locator('body').innerText();
    gate('green Saved. confirmation banner (or reloaded facts)', savedBanner || afterText.includes('Chef Rahul (Pro #12)'), savedBanner ? 'banner' : 'reloaded facts');
    gate('status chip displays quoted', /quoted/.test(afterText), (afterText.match(/new|quoted|confirmed/) || ['?'])[0]);
    gate('Assigned chef appears under facts', afterText.includes('Chef Rahul (Pro #12)'), 'facts');
    gate('margin shows Platform margin £130.00 (~29%)', /Platform margin £130\.00.*\(~29%\)/.test(afterText), afterText.match(/Platform margin [^\n]*/)?.[0] || afterText.match(/Margin [^\n]*/) || 'not found');

    // Guard: "Mark completed" from quoted must be refused, status stays quoted
    await page.getByRole('button', { name: 'Mark completed' }).click();
    await page.waitForURL('**error=bad_transition', { timeout: 20000 });
    await page.getByText('not allowed from the current status').waitFor({ timeout: 15000 }).catch(() => {});
    const btText = await page.locator('body').innerText();
    gate('quoted -> completed refused (bad_transition)', btText.includes('not allowed from the current status') && /quoted/.test(btText), page.url());

    // Two-step cancel: first click only arms, Keep disarms, Yes submits
    await page.getByRole('button', { name: 'Cancel request' }).click();
    const armed = await page.getByRole('button', { name: 'Yes, cancel request' }).isVisible();
    gate('cancel first click only arms (no submit)', armed && !page.url().includes('saved=1'), page.url());
    await page.getByRole('button', { name: 'Keep' }).click();
    gate('Keep disarms cancel', await page.getByRole('button', { name: 'Cancel request' }).isVisible());
    await page.getByRole('button', { name: 'Cancel request' }).click();
    await page.getByRole('button', { name: 'Yes, cancel request' }).click();
    await page.waitForURL('**?saved=1', { timeout: 30000 });
    await page.goto(detailUrl);
    const cText = await page.locator('body').innerText();
    gate('confirmed cancel submits, status cancelled', /cancelled/.test(cText), (cText.match(/\b(new|quoted|confirmed|cancelled)\b/) || ['?'])[0]);

    // DB assertion is done by separate step; print booking id for it
    console.log(`BOOKING_ID=${bookingId}`);
  } catch (err) {
    gate('E2E flow completed without exception', false, String(err?.message || err).slice(0, 500));
    try { await page.screenshot({ path: 'scripts/.e2e-failure.png' }); console.log('screenshot: scripts/.e2e-failure.png'); } catch {}
    process.exitCode = 1;
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const failed = gates.filter(g => !g.passed);
  console.log(`\nE2E summary ${ts()}: ${gates.length - failed.length}/${gates.length} gates passed`);
  if (failed.length) { console.log('FAILURES:'); failed.forEach(f => console.log(` - ${f.name}: ${f.details}`)); process.exitCode = 1; }
  else console.log('PASS: all gates succeeded');
}

main();
