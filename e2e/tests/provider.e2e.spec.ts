import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP } from '../support/env';
import { createOfferedBooking, deleteBooking, getStartCode, serviceClient } from '../support/fixtures';

// Provider lifecycle — the app's least-covered flow: go online, receive an
// offer, accept it, climb the status ladder with the customer's start code,
// and complete with a photo.
test.describe('provider job lifecycle', () => {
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

  async function signIn(page: import('@playwright/test').Page) {
    await page.goto(`${APP_URLS.provider}/login`);
    await page.waitForFunction(() => {
      const el = document.getElementById('phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    });
    await page.locator('#phone').fill(SEED.provider.phoneNational);
    await page.getByRole('button', { name: /send code/i }).click();
    await page.locator('#otp').fill(TEST_OTP);
    await page.getByRole('button', { name: 'Verify and continue' }).click();
    await expect(page).toHaveURL(new RegExp(`^${APP_URLS.provider}/?$`));
  }

  test('online → offer → accept → status ladder → complete', async ({ page }) => {
    await signIn(page);

    // Go online so the cascade would consider this provider (the toggle is the
    // dashboard's availability switch).
    const online = page.getByRole('switch', { name: /Accept job offers/i });
    await online.waitFor({ state: 'visible' });
    if ((await online.getAttribute('aria-checked')) !== 'true') {
      await online.click();
      await expect(online).toHaveAttribute('aria-checked', 'true');
    }

    // The seeded offer is waiting on /offers.
    await page.goto(`${APP_URLS.provider}/offers`);
    await page.getByRole('button', { name: 'Accept job' }).first().click();
    await expect(page.getByText(/accepted/i).first()).toBeVisible();

    // Status ladder: on_the_way (swipe), arrived → in_progress (start code).
    await page.goto(`${APP_URLS.provider}/jobs`);
    await page.locator('a[href*="/jobs/"]').last().click();
    await expect(page).toHaveURL(new RegExp(`/jobs/[0-9a-f-]{36}$`));

    // Swipe-to-start: drag the handle across its track.
    const track = page.getByText('Swipe to start route').locator('..');
    await track.waitFor({ state: 'visible' });
    const box = await track.boundingBox();
    if (!box) throw new Error('swipe track not visible');
    await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();

    // Start the job with the code only the customer can see.
    const startCode = await getStartCode(admin, bookingId);
    const codeInput = page.locator(
      'input[inputmode="numeric"][maxlength="4"], input[autocomplete="one-time-code"]',
    );
    await codeInput.first().fill(startCode);
    await page.getByRole('button', { name: 'Verify and Start Job' }).click();
    await expect(page.getByText(/in progress/i).first()).toBeVisible();

    // Complete with a (tiny, valid) completion photo.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    await page.locator('input[type="file"]').setInputFiles({
      name: 'completion.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await page.getByRole('button', { name: 'Complete and Submit Job' }).click();
    await expect(page.getByText(/completed/i).first()).toBeVisible({ timeout: 30_000 });
  });
});
