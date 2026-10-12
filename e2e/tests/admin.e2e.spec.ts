import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { APP_URLS } from '../support/env';
import {
  adminAuditRows,
  createOfferedBooking,
  deleteBooking,
  serviceClient,
} from '../support/fixtures';
import { totpCode } from '../support/totp';

// Admin console: TOTP login, booking assignment, and database-backed catalogue
// edits. The catalogue tests deliberately exercise the admin UI, then flush
// the customer cache through the public revalidation contract.
test.describe('admin login + assignment + catalogue', () => {
  test.describe.configure({ mode: 'serial' });

  let admin: ReturnType<typeof serviceClient>;
  let bookingId: string;
  let subcategoryId: string;
  let skuId: string;
  let subcategorySlug: string;
  let initialSubcategoryName: string;
  let editedSubcategoryName: string;
  let adminStorage: Awaited<ReturnType<BrowserContext['storageState']>>;

  async function signInWithTotp(page: Page) {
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

  async function openAdminPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
    const context = await browser.newContext({ storageState: adminStorage });
    return { context, page: await context.newPage() };
  }

  async function revalidateCustomer(page: Page) {
    const secret = process.env.REVALIDATE_SECRET;
    if (!secret) throw new Error('REVALIDATE_SECRET is required for catalogue cache assertions');
    const response = await page.request.post(`${APP_URLS.customer}/api/revalidate`, {
      headers: { authorization: `Bearer ${secret}` },
      data: { tags: ['catalog-tree', 'homepage-data'] },
    });
    expect(response.ok()).toBe(true);
  }

  async function auditActions(entityId: string): Promise<string[]> {
    const { data, error } = await admin
      .schema('audit')
      .from('admin_action_logs')
      .select('action_type')
      .eq('entity_id', entityId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as { action_type: string }[]).map((row) => row.action_type);
  }

  test.beforeAll(async ({ browser }) => {
    admin = serviceClient();
    const booking = await createOfferedBooking(admin);
    bookingId = booking.bookingId;

    const { data: category, error: categoryError } = await admin
      .from('service_categories')
      .select('id')
      .eq('is_customer_visible', true)
      .order('sort_order')
      .limit(1)
      .single();
    if (categoryError || !category)
      throw categoryError ?? new Error('no visible category for catalogue fixture');

    const suffix = Date.now().toString(36);
    initialSubcategoryName = `Admin PR6 ${suffix}`;
    subcategorySlug = `admin-pr6-${suffix}`;
    editedSubcategoryName = `${initialSubcategoryName} edited`;
    const { data: subcategory, error: subcategoryError } = await admin
      .from('service_subcategories')
      .insert({
        category_id: category.id,
        slug: subcategorySlug,
        name: initialSubcategoryName,
        description: 'Playwright catalogue fixture',
        sort_order: 9999,
        is_active: true,
      })
      .select('id')
      .single();
    if (subcategoryError || !subcategory)
      throw subcategoryError ?? new Error('could not create subcategory fixture');
    subcategoryId = subcategory.id;

    const { data: sku, error: skuError } = await admin
      .from('service_skus')
      .insert({
        subcategory_id: subcategoryId,
        slug: `admin-pr6-service-${suffix}`,
        name: `Admin PR6 service ${suffix}`,
        min_price_pence: 1000,
        max_price_pence: 1500,
        duration_mins: 60,
        is_active: true,
      })
      .select('id')
      .single();
    if (skuError || !sku) throw skuError ?? new Error('could not create SKU fixture');
    skuId = sku.id;

    const context = await browser.newContext();
    const loginPage = await context.newPage();
    await signInWithTotp(loginPage);
    adminStorage = await context.storageState();
    await context.close();
  });

  test.afterAll(async () => {
    if (skuId) await admin.from('service_skus').delete().eq('id', skuId);
    if (subcategoryId) await admin.from('service_subcategories').delete().eq('id', subcategoryId);
    if (bookingId) await deleteBooking(admin, bookingId);
    await admin.auth.signOut().catch(() => {});
  });

  test('assign booking → audit row lands', async ({ browser }) => {
    const { context, page } = await openAdminPage(browser);
    try {
      await page.goto(`${APP_URLS.admin}/bookings/${bookingId}`);
      await page.getByRole('link', { name: 'Assign provider' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(`^Assign `) })).toBeVisible();

      const submit = page.getByRole('button', { name: 'Assign provider' });
      await submit.waitFor({ state: 'visible' });
      const selectable = page
        .locator('[data-provider-id], input[type="radio"], [role="radio"]')
        .first();
      await selectable.waitFor({ state: 'visible' });
      await selectable.click();
      await submit.click();
      await expect(page.getByText(/assigned/i).first()).toBeVisible({ timeout: 30_000 });

      const rows = await adminAuditRows(admin, bookingId);
      expect(rows.length).toBeGreaterThan(0);
      expect(String(rows[0].action_type)).toMatch(/assign/i);
      expect(rows[0].actor_user_id).toBeTruthy();

      await page.goto(`${APP_URLS.admin}/audit`);
      await expect(
        page.locator('table').getByText(String(rows[0].action_type), { exact: false }).first(),
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('edit a subcategory name → the customer /browse shows it after /api/revalidate', async ({
    browser,
  }) => {
    test.skip(
      !process.env.REVALIDATE_SECRET,
      'REVALIDATE_SECRET is required for cache propagation assertions',
    );
    const { context, page } = await openAdminPage(browser);
    try {
      await page.goto(`${APP_URLS.admin}/services`);
      const row = page.locator(`a[href="/services/${subcategoryId}"]`).locator('xpath=../..');
      await row.getByText('Edit', { exact: true }).click();
      await row.getByLabel('Name').fill(editedSubcategoryName);
      await row.getByRole('button', { name: 'Save subcategory' }).click();
      await expect(page.getByText(editedSubcategoryName, { exact: true })).toBeVisible();

      await revalidateCustomer(page);
      const customerContext = await browser.newContext();
      const customer = await customerContext.newPage();
      try {
        await customer.goto(
          `${APP_URLS.customer}/browse?q=${encodeURIComponent(editedSubcategoryName)}`,
        );
        await expect(
          customer.getByText(editedSubcategoryName, { exact: true }).first(),
        ).toBeVisible();
      } finally {
        await customerContext.close();
      }

      expect(await auditActions(subcategoryId)).toContain('SUBCATEGORY_UPDATE');
    } finally {
      await context.close();
    }
  });

  test('deactivate a subcategory → gone from customer /browse', async ({ browser }) => {
    test.skip(
      !process.env.REVALIDATE_SECRET,
      'REVALIDATE_SECRET is required for cache propagation assertions',
    );
    const { context, page } = await openAdminPage(browser);
    try {
      await page.goto(`${APP_URLS.admin}/services`);
      const row = page.locator(`a[href="/services/${subcategoryId}"]`).locator('xpath=../..');
      await row.getByRole('button', { name: 'Deactivate' }).click();
      await expect(page.getByText('Hidden', { exact: true })).toBeVisible();

      await revalidateCustomer(page);
      const customerContext = await browser.newContext();
      const customer = await customerContext.newPage();
      try {
        await customer.goto(
          `${APP_URLS.customer}/browse?q=${encodeURIComponent(editedSubcategoryName)}`,
        );
        await expect(
          customer.getByRole('heading', { name: 'No services match those filters' }),
        ).toBeVisible();
      } finally {
        await customerContext.close();
      }

      expect(await auditActions(subcategoryId)).toContain('SUBCATEGORY_DEACTIVATE');
    } finally {
      await context.close();
    }
  });
});
