import { expect, test, type Page } from '@playwright/test';
import { serviceClient } from '../support/fixtures';
import { APP_URLS, SEED, TEST_OTP } from '../support/env';
import { totpCode } from '../support/totp';

// Browser-level checks for the chef quote form that unit tests cannot see:
//
// 1. Enter inside the price field is IMPLICIT SUBMISSION. The browser clicks
//    the form's first submit button; before DefaultSaveSubmit that was "Send
//    Quote", so a keypress quoted the booking and emailed the customer (test
//    run 2026-09-27, finding F1). Only a real browser exercises that path.
// 2. The hidden default button must stay out of the Tab order.
// 3. The customer accept is one conditional statement that pins the price the
//    customer saw: a requote that has not reached the page must 409, never
//    confirm at the old number.
//
// Runs against the local stack like every other spec here. Resend is not
// configured locally, so "no email" is proven by "status never left requested".

// Dev-server compile budget: first render of each route is slow locally.
const SLOW = 120_000;

async function signInAdmin(page: Page) {
  await page.goto(`${APP_URLS.admin}/login`, { timeout: SLOW });
  await page.getByRole('textbox', { name: 'Email' }).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByRole('textbox', { name: 'Password' }).fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole('button', { name: /Sign in/i }).click();

  // global-setup wipes factors, so every run enrolls and prints the manual key.
  // Against `next dev` the first hit on /api/auth/login compiles the route,
  // so allow well beyond the default action timeout here.
  const panel = page.getByText(/Manual key:/i);
  await panel.waitFor({ state: 'visible', timeout: SLOW });
  const secret = (await panel.textContent())?.split('Manual key:')[1]?.trim().split(/\s+/)[0];
  if (!secret) throw new Error('could not read the enrollment secret from the login page');
  await page.getByRole('textbox', { name: /Six-digit code/i }).fill(totpCode(secret));
  await page.getByRole('button', { name: /verify|sign in/i }).click();
  await expect(page).toHaveURL(new RegExp(`^${APP_URLS.admin}/?$`), { timeout: SLOW });
}

async function signInCustomer(page: Page) {
  await page.goto(`${APP_URLS.customer}/login`, { timeout: SLOW });
  await page.waitForLoadState('networkidle');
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
  await expect(page).toHaveURL(`${APP_URLS.customer}/`, { timeout: SLOW });
}

test.describe.configure({ mode: 'serial', timeout: 300_000 });

test.describe('chef quote form: Enter key, tab order, pinned-price accept', () => {
  const admin = serviceClient();
  let bookingId: string;
  // One admin session for the whole file: global-setup wipes TOTP factors once
  // per run, so only the first login can enroll, and ~8 logins trip lockout.
  let adminPage: Page;

  async function row() {
    const { data, error } = await admin
      .from('chef_bookings')
      .select('status, quoted_price_pence, chef_payout_pence')
      .eq('id', bookingId)
      .single();
    if (error) throw error;
    return data as { status: string; quoted_price_pence: number | null; chef_payout_pence: number | null };
  }

  test.beforeAll(async ({ browser }) => {
    adminPage = await (await browser.newContext()).newPage();
    await signInAdmin(adminPage);

    const { data, error } = await admin
      .from('chef_bookings')
      .insert({
        customer_id: SEED.customer.id,
        event_type: 'dinner_party',
        event_date: new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10),
        guest_count: 8,
        time_slot: 'dinner',
        cuisine: ['Bengali'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        helpers_count: 1,
        address: 'Quote-form e2e address',
        notes: 'e2e chef-quote-form',
      })
      .select('id')
      .single();
    if (error) throw error;
    bookingId = data.id;
  });

  test.afterAll(async () => {
    if (bookingId) await admin.from('chef_bookings').delete().eq('id', bookingId);
    await admin.auth.signOut().catch(() => {});
    await adminPage?.context().close().catch(() => {});
  });

  test('admin: Enter in the price field saves, never quotes (three presses)', async () => {
    const page = adminPage;
    await page.goto(`${APP_URLS.admin}/chef-requests/${bookingId}`, { timeout: SLOW });

    for (let i = 0; i < 3; i += 1) {
      const price = page.locator('#req-quote');
      await price.fill('475');
      await page.locator('#req-payout').fill('320');
      await price.press('Enter');

      await expect(page).toHaveURL(/saved=1&action=saved/, { timeout: SLOW });
      await expect(page.getByText('Saved.')).toBeVisible();
      await expect(page.getByText(/sent to customer via email/)).toHaveCount(0);

      const r = await row();
      expect(r.status, `press ${i + 1}`).toBe('requested');
      expect(r.quoted_price_pence).toBe(47500);
      expect(r.chef_payout_pence).toBe(32000);
    }
  });

  test('admin: hidden default Save is not reachable with Tab', async () => {
    const page = adminPage;
    await page.goto(`${APP_URLS.admin}/chef-requests/${bookingId}`, { timeout: SLOW });

    const hidden = page.locator('form:has(#req-quote) button[type="submit"]').first();
    await expect(hidden).toHaveText('Save');
    await expect(hidden).toHaveAttribute('tabindex', '-1');

    await page.locator('#req-quote').focus();
    const visited: string[] = [];
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      visited.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          return `${el?.tagName}:${el?.id || el?.textContent?.trim() || ''}`;
        }),
      );
    }
    expect(visited).not.toContain('BUTTON:Save');
    expect(visited[0]).toBe('INPUT:req-payout');
  });

  test('admin: clicking Send Quote quotes with the intent of the button pressed', async () => {
    const page = adminPage;
    await page.goto(`${APP_URLS.admin}/chef-requests/${bookingId}`, { timeout: SLOW });

    await page.locator('#req-quote').fill('475');
    await page.locator('#req-payout').fill('320');
    await page.getByRole('button', { name: 'Send Quote → QUOTED' }).click();

    await expect(page).toHaveURL(/saved=1&action=quote_sent/, { timeout: SLOW });
    await expect(page.getByText(/Quote \(£475\.00\) sent to customer/)).toBeVisible();
    expect((await row()).status).toBe('quoted');
  });

  test('customer: a stale accept 409s after a requote, a fresh accept pins the new price', async ({
    page,
  }) => {
    await signInCustomer(page);
    await page.goto(`${APP_URLS.customer}/bookings/chef/${bookingId}`, { timeout: SLOW });
    await expect(page.getByText('£475.00')).toBeVisible({ timeout: SLOW });

    // Requote lands while the page still shows £475 — simulate the customer
    // pressing Accept before realtime delivered it: same session, old price.
    const { error } = await admin
      .from('chef_bookings')
      .update({ quoted_price_pence: 50000 })
      .eq('id', bookingId);
    if (error) throw error;

    const stale = await page.evaluate(async (id) => {
      const res = await fetch(`/api/chef-bookings/${id}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'accept', quoted_price_pence: 47500 }),
      });
      return { status: res.status, body: await res.json() };
    }, bookingId);
    expect(stale).toEqual({ status: 409, body: { error: 'quote_changed' } });
    expect((await row()).status).toBe('quoted');

    // Realtime brings the page to £500; the real button then pins 50000.
    await expect(page.getByText('£500.00')).toBeVisible({ timeout: SLOW });
    const accept = page.waitForRequest((req) => req.url().includes('/respond') && req.method() === 'POST');
    await page.getByRole('button', { name: 'Accept & Confirm' }).click();
    expect(JSON.parse((await accept).postData() ?? '{}')).toEqual({
      action: 'accept',
      quoted_price_pence: 50000,
    });

    await expect(page.getByText(/Confirmed — your chef is booked/)).toBeVisible({ timeout: SLOW });
    const r = await row();
    expect(r.status).toBe('confirmed');
    expect(r.quoted_price_pence).toBe(50000);
  });
});
