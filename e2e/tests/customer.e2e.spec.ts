import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP } from '../support/env';

// The customer home renders the mobile service tree ONLY under a mobile user
// agent — isMobileUA() is read server-side ((dashboard)/page.tsx). A 390px
// viewport alone would silently walk the desktop tree and verify nothing, so
// this whole suite runs as an iPhone.
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 ' +
    '(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});

async function signInAsSeededCustomer(page: import('@playwright/test').Page) {
  await page.goto(`${APP_URLS.customer}/login`);
  // Same hydration guard as quality.spec.ts: fill only after React owns the
  // controlled input, otherwise the value is wiped and Send stays disabled.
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
  await expect(page).toHaveURL(`${APP_URLS.customer}/`);
}

/** First visible link whose href starts with `prefix` (e.g. "/services/cleaning"). */
async function firstHref(page: import('@playwright/test').Page, prefix: string): Promise<string> {
  const link = page.locator(`a[href^="${prefix}"]:visible`).first();
  await link.waitFor({ state: 'visible' });
  const href = await link.getAttribute('href');
  if (!href) throw new Error(`no link found with href prefix ${prefix}`);
  return href;
}

test.describe('customer happy path', () => {
  test('home → category → subcategory → book a job with cash', async ({ page }) => {
    await signInAsSeededCustomer(page);

    // The mobile tree is what a phone user actually walks.
    const categoryHref = await firstHref(page, '/services/');
    expect(categoryHref).toMatch(/^\/services\/[a-z0-9-]+$/);
    await page.goto(`${APP_URLS.customer}${categoryHref}`);

    const subHref = await firstHref(page, `${categoryHref}/`);
    expect(subHref.split('/').length).toBeGreaterThan(3);
    await page.goto(`${APP_URLS.customer}${subHref}`);

    // A concrete service card leads into the three-step wizard.
    let bookHref: string;
    const directBook = page.locator('a[href^="/book/"]');
    if (await directBook.count() > 0 && await directBook.first().isVisible()) {
      bookHref = await directBook.first().getAttribute('href') ?? '';
    } else {
      const details = page.locator('details').first();
      if (await details.count() > 0) {
        await details.locator('summary').click();
        const detailLink = details.locator('a[href*="/services/"]').first();
        await detailLink.waitFor({ state: 'visible', timeout: 5000 });
        const detailHref = await detailLink.getAttribute('href');
        if (detailHref) await page.goto(`${APP_URLS.customer}${detailHref}`);
      }
      bookHref = await firstHref(page, '/book/');
    }
    await page.goto(`${APP_URLS.customer}${bookHref}`);
    await expect(page.getByText('Where should we come?')).toBeVisible();

    // Step 1 (address): the seeded default address is preselected — advance.
    // Step 2 (schedule): a platform window is preselected — advance.
    const next = page.getByRole('button', { name: 'Next', exact: false }).first();
    await next.click();
    await next.click();

    // Step 3 (confirm): pay with cash and place the booking.
    const cashRadio = page.getByRole('radio', { name: /Cash|Pay after/i });
    await cashRadio.waitFor({ state: 'attached' });
    await cashRadio.check();
    await page.getByRole('button', { name: /^Confirm( booking)?/ }).first().click();

    await expect(page).toHaveURL(/\/book\/success\?id=/, { timeout: 30_000 });

    // The new job is visible in the customer's bookings list.
    await page.goto(`${APP_URLS.customer}/bookings`);
    await expect(page.getByText('£').first()).toBeVisible();
  });
});
