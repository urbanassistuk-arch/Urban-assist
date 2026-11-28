const { test, expect } = require('@playwright/test');

test.describe('Urban Assist deployed web apps (read-only load)', () => {
  test('customer app — home and services', async ({ page }) => {
    const homeRes = await page.goto('https://www.urbanassist.co.uk/', {
      waitUntil: 'domcontentloaded',
    });
    expect(homeRes).not.toBeNull();
    expect(homeRes.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();

    const servicesRes = await page.goto('https://www.urbanassist.co.uk/services', {
      waitUntil: 'domcontentloaded',
    });
    expect(servicesRes).not.toBeNull();
    expect(servicesRes.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
  });

  test('provider app — login page', async ({ page }) => {
    const res = await page.goto('https://provider.urbanassist.co.uk/login?redirect=%2F', {
      waitUntil: 'domcontentloaded',
    });
    expect(res).not.toBeNull();
    expect(res.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
  });

  test('admin app — login page', async ({ page }) => {
    const res = await page.goto('https://admin.urbanassist.co.uk/login?redirect=%2F', {
      waitUntil: 'domcontentloaded',
    });
    expect(res).not.toBeNull();
    expect(res.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
  });
});
