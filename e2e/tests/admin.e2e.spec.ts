import { expect, test } from '@playwright/test';
import { APP_URLS } from '../support/env';
import { adminAuditRows, createOfferedBooking, deleteBooking, serviceClient } from '../support/fixtures';
import { totpCode } from '../support/totp';

// Admin console: login including the full TOTP dance, manual assignment of an
// unassigned booking, and the audit trail that assignment must leave behind.
test.describe('admin login + assignment + audit', () => {
  let admin: ReturnType<typeof serviceClient>;
  let bookingId: string;

  test.beforeAll(async () => {
    admin = serviceClient();
    const fixture = await createOfferedBooking(admin);
    bookingId = fixture.bookingId;
  });

  test.afterAll(async () => {
    if (bookingId) await deleteBooking(admin, bookingId);
    await admin.auth.signOut().catch(() => {});
  });

  async function signInWithTotp(page: import('@playwright/test').Page) {
    const email = process.env.E2E_ADMIN_EMAIL!;
    const password = process.env.E2E_ADMIN_PASSWORD!;

    await page.goto(`${APP_URLS.admin}/login`);
    await page.getByLabel('Email').locator('input').fill(email);
    await page.getByLabel('Password').locator('input').fill(password);
    await page.getByRole('button', { name: /Sign in/i }).click();

    // First login of the run enrolls TOTP; the page prints the manual key.
    const panel = page.getByText(/Manual key:/i);
    await panel.waitFor({ state: 'visible' });
    const secret = (await panel.textContent())?.split('Manual key:')[1]?.trim().split(/\s+/)[0];
    if (!secret) throw new Error('could not read the enrollment secret from the login page');

    await page.getByLabel('Six-digit code').locator('input').fill(totpCode(secret));
    await page.getByRole('button', { name: /verify|sign in/i }).click();

    await expect(page).toHaveURL(new RegExp(`^${APP_URLS.admin}/?$`));
  }

  test('login (TOTP) → assign booking → audit row lands', async ({ page }) => {
    await signInWithTotp(page);

    // Booking detail → assign workspace.
    await page.goto(`${APP_URLS.admin}/bookings/${bookingId}`);
    await page.getByRole('link', { name: 'Assign provider' }).click();
    await expect(page.getByRole('heading', { name: new RegExp(`^Assign `) })).toBeVisible();

    // Pick a candidate row from the engine-ranked list rather than a hardcoded
    // name, then confirm.
    const submit = page.getByRole('button', { name: 'Assign provider' });
    await submit.waitFor({ state: 'visible' });
    const selectable = page
      .locator('[data-provider-id], input[type="radio"], [role="radio"]')
      .first();
    await selectable.waitFor({ state: 'visible' });
    await selectable.click();
    await submit.click();
    await expect(page.getByText(/assigned/i).first()).toBeVisible({ timeout: 30_000 });

    // The audit trail is the real assertion: an admin_action_logs row must exist
    // for this booking, and the /audit table must surface it.
    const rows = await adminAuditRows(admin, bookingId);
    expect(rows.length).toBeGreaterThan(0);
    expect(String(rows[0].action_type)).toMatch(/assign/i);
    expect(rows[0].actor_user_id).toBeTruthy();

    await page.goto(`${APP_URLS.admin}/audit`);
    const actionType = String(rows[0].action_type);
    await expect(page.locator('table').getByText(actionType, { exact: false }).first()).toBeVisible();
  });
});
