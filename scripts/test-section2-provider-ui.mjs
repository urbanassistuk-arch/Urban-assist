import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import path from 'node:path';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const PROVIDER_URL = 'http://localhost:3001';
const PENDING_NATIONAL = '7700900002';
const PENDING_ID = 'a0000000-0000-4000-8000-000000000002';

const APPROVED_NATIONAL = '7700900001';
const APPROVED_ID = 'a0000000-0000-4000-8000-000000000001';
const TEST_OTP = '123456';

const results = [];

function record(name, passed, details) {
  results.push({ name, passed, details });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}`);
  console.log(`  Details: ${JSON.stringify(details, null, 2)}\n`);
}

async function main() {
  const service = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Ensure Pending provider has no documents initially, pending status, bg_consent: false
  await service.from('provider_documents').delete().eq('provider_id', PENDING_ID);
  await service.from('profiles').update({
    kyc_status: 'pending',
    dbs_verified_until: null,
    registration_completed: true,
    bg_consent: false,
  }).eq('id', PENDING_ID);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('--- Starting Section 2: Provider Happy Path UI Tests ---');

  // Step 1: Sign in as pending provider (447700900002)
  await page.goto(`${PROVIDER_URL}/login`);
  await page.waitForFunction(() => {
    const el = document.getElementById('phone');
    return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
  });
  await page.locator('#phone').fill(PENDING_NATIONAL);
  await page.getByRole('button', { name: /send code/i }).click();
  await page.locator('#otp').fill(TEST_OTP);
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await page.waitForURL(url => url.pathname === '/' || url.pathname === '/documents' || url.pathname.startsWith('/onboarding'), { timeout: 15000 });
  console.log('Signed in pending provider, current URL:', page.url());

  // Navigate to /onboarding (or /documents)
  await page.goto(`${PROVIDER_URL}/onboarding`);
  await page.waitForLoadState('networkidle');

  // 1. Confirm three upload cards: government ID, selfie, and "3. DBS CERTIFICATE"
  {
    const hasCard1 = await page.getByText('1. UPLOAD GOVERNMENT ID').isVisible();
    const hasCard2 = await page.getByText('2. TAKE A SELFIE').isVisible();
    const hasCard3 = await page.getByText('3. DBS CERTIFICATE').isVisible();
    const passed = hasCard1 && hasCard2 && hasCard3;
    record('1. Three upload cards visible (ID, Selfie, 3. DBS CERTIFICATE)', passed, { hasCard1, hasCard2, hasCard3 });
  }

  // 2. On DBS card, confirm file input is disabled until level + issue date are chosen
  // Helper text: "Add the level and issue date first"
  {
    const dbsCard = page.locator('div:has-text("3. DBS CERTIFICATE")').last();
    const helperText = await page.getByText('Add the level and issue date first').isVisible();
    const fileInput = dbsCard.locator('input[type="file"]');
    const isDisabled = await fileInput.isDisabled();
    const passed = helperText && isDisabled;
    record('2. DBS file input disabled before metadata, helper text present', passed, { helperText, isDisabled });
  }

  // 3. Issue date input max = today
  {
    const issueDateInput = page.locator('#dbs-issued-on');
    const maxAttr = await issueDateInput.getAttribute('max');
    const today = new Date().toISOString().slice(0, 10);
    const passed = maxAttr === today;
    record('3. DBS issue date max attribute is today', passed, { maxAttr, today });
  }

  // 4. Test PDF as selfie -> must be rejected with "Choose a JPEG, PNG or WebP image."
  {
    const selfieCard = page.locator('div:has-text("2. TAKE A SELFIE")').last();
    const selfieInput = selfieCard.locator('input[type="file"]');
    await selfieInput.setInputFiles(path.resolve('data/test-docs/selfie.pdf'));
    await page.waitForTimeout(500);
    const errText = await page.getByText('Choose a JPEG, PNG or WebP image.').isVisible();
    record('4. Reject PDF as selfie with exact error message', errText, { errText });
  }

  // 5. Upload valid selfie (JPEG) and valid ID (JPEG)
  {
    const selfieCard = page.locator('div:has-text("2. TAKE A SELFIE")').last();
    const selfieInput = selfieCard.locator('input[type="file"]');
    await selfieInput.setInputFiles(path.resolve('data/test-docs/selfie.jpg'));
    await page.waitForSelector('text=✓ Selfie Uploaded', { timeout: 10000 });

    const idCard = page.locator('div:has-text("1. UPLOAD GOVERNMENT ID")').last();
    const idInput = idCard.locator('input[type="file"]');
    await idInput.setInputFiles(path.resolve('data/test-docs/id.jpg'));
    await page.waitForSelector('text=✓ ID Uploaded', { timeout: 10000 });

    const idUploaded = await page.getByText('✓ ID Uploaded').isVisible();
    const selfieUploaded = await page.getByText('✓ Selfie Uploaded').isVisible();
    record('5. Upload valid ID and Selfie', idUploaded && selfieUploaded, { idUploaded, selfieUploaded });
  }

  // 6. Confirm submit button disabled while DBS is missing
  {
    const submitBtn = page.getByRole('button', { name: /SUBMIT/i }).first();
    const isDisabledWithoutDbs = await submitBtn.isDisabled();
    record('6a. Submit button disabled when DBS is missing', isDisabledWithoutDbs, { isDisabledWithoutDbs });

    // Submit with only ID + selfie via API to confirm it reports missing: ["dbs"]
    const apiResult = await page.evaluate(async () => {
      const res = await fetch('/api/kyc/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bg_consent: true }),
      });
      return { status: res.status, body: await res.json() };
    });
    const missingDbs = apiResult.status === 200 &&
                      apiResult.body?.complete === false &&
                      Array.isArray(apiResult.body?.missing) &&
                      apiResult.body.missing.includes('dbs');
    record('6b. API /api/kyc/verify with only ID + selfie reports missing: ["dbs"]', missingDbs, apiResult);
  }

  // 7. Select DBS level and issue date -> file input enables
  {
    await page.locator('#dbs-level').selectOption('enhanced');
    const pastDate = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    await page.locator('#dbs-issued-on').fill(pastDate);
    await page.waitForTimeout(300);

    const dbsCard = page.locator('div:has-text("3. DBS CERTIFICATE")').last();
    const fileInput = dbsCard.locator('input[type="file"]');
    const isNowEnabled = await fileInput.isEnabled();
    const browseText = await page.getByText('BROWSE FILES').isVisible();
    record('7. DBS file input enables once level & issue date entered', isNowEnabled && browseText, { isNowEnabled, browseText });
  }

  // 8. Upload PDF certificate -> check submit button disabled without consent, enabled with consent
  {
    const dbsCard = page.locator('div:has-text("3. DBS CERTIFICATE")').last();
    const fileInput = dbsCard.locator('input[type="file"]');
    await fileInput.setInputFiles(path.resolve('data/test-docs/dbs.pdf'));
    await page.waitForSelector('text=✓ DBS Uploaded', { timeout: 10000 });

    const submitBtn = page.getByRole('button', { name: /SUBMIT/i }).first();
    const disabledWithoutConsent = await submitBtn.isDisabled();

    // Now tick background-check consent
    const consentCheckbox = page.locator('input[type="checkbox"]');
    await consentCheckbox.check();
    const enabledWithConsent = await submitBtn.isEnabled();

    const passed = disabledWithoutConsent && enabledWithConsent;
    record('8. Consent box controls submit button when all 3 docs present', passed, { disabledWithoutConsent, enabledWithConsent });
  }

  // 9. Remove DBS document -> confirm submit button disables again
  {
    const dbsCard = page.locator('div:has-text("3. DBS CERTIFICATE")').last();
    const removeBtn = dbsCard.locator('button[aria-label="Remove document"]');
    await removeBtn.click();
    await page.waitForTimeout(300);

    const confirmModalRemove = page.getByRole('button', { name: 'Remove', exact: true });
    if (await confirmModalRemove.isVisible()) {
      await confirmModalRemove.click();
    }

    await page.waitForSelector('text=Document removed', { timeout: 10000 });
    const submitBtn = page.getByRole('button', { name: /SUBMIT/i }).first();
    const disabledAgain = await submitBtn.isDisabled();
    record('9. Removing DBS document disables submit button again', disabledAgain, { disabledAgain });
  }

  // 10. Re-enter DBS level, date, and upload PNG certificate, then submit!
  {
    await page.locator('#dbs-level').selectOption('standard');
    const pastDate = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
    await page.locator('#dbs-issued-on').fill(pastDate);

    const dbsCard = page.locator('div:has-text("3. DBS CERTIFICATE")').last();
    const fileInput = dbsCard.locator('input[type="file"]');
    await fileInput.setInputFiles(path.resolve('data/test-docs/dbs.png'));
    await page.waitForSelector('text=✓ DBS Uploaded', { timeout: 10000 });

    // Submit with all 3 docs via API
    const apiResult = await page.evaluate(async () => {
      const res = await fetch('/api/kyc/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bg_consent: true }),
      });
      return { status: res.status, body: await res.json() };
    });

    const passed = apiResult.status === 200 &&
                   apiResult.body?.complete === true &&
                   Array.isArray(apiResult.body?.missing) &&
                   apiResult.body.missing.length === 0;

    record('10. Submit KYC with all 3 documents reports missing: [] and complete: true', passed, apiResult);
  }

  await context.close();

  // 11. Test Grandfathered Provider (447700900001)
  // Ensure approved provider has no redirect to /onboarding
  {
    const approvedContext = await browser.newContext();
    const approvedPage = await approvedContext.newPage();

    await approvedPage.goto(`${PROVIDER_URL}/login`);
    await approvedPage.waitForFunction(() => {
      const el = document.getElementById('phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    });
    await approvedPage.locator('#phone').fill(APPROVED_NATIONAL);
    await approvedPage.getByRole('button', { name: /send code/i }).click();

    await approvedPage.waitForTimeout(500);
    const otpInput = approvedPage.locator('#otp');
    if (await otpInput.isVisible()) {
      await otpInput.fill(TEST_OTP);
      await approvedPage.getByRole('button', { name: 'Verify and continue' }).click();
    }

    await approvedPage.waitForURL(url => url.pathname === '/' || url.pathname === '/documents' || url.pathname.startsWith('/onboarding'), { timeout: 15000 });
    const finalUrl = approvedPage.url();
    const notBounced = !finalUrl.includes('/onboarding');
    record('11. Grandfathered approved provider (447700900001) is NOT bounced to /onboarding', notBounced, { finalUrl });

    // Also navigate to /documents as approved provider: confirm it loads without bouncing to /onboarding
    await approvedPage.goto(`${PROVIDER_URL}/documents`);
    await approvedPage.waitForLoadState('networkidle');
    const docsUrl = approvedPage.url();
    const docsNotBounced = docsUrl.includes('/documents') && !docsUrl.includes('/onboarding');
    record('11b. Approved provider can access /documents without being bounced to /onboarding', docsNotBounced, { docsUrl });

    await approvedContext.close();
  }

  await browser.close();

  // Reset pending provider back to clean state
  await service.from('provider_documents').delete().eq('provider_id', PENDING_ID);
  await service.from('profiles').update({ kyc_status: 'pending', dbs_verified_until: null, bg_consent: false }).eq('id', PENDING_ID);

  console.log(`\n========================================`);
  console.log(`Section 2 Provider Flow: ${results.every(r => r.passed) ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
  console.log(`Passed: ${results.filter(r => r.passed).length}/${results.length}`);
  console.log(`========================================\n`);
}

main().catch(err => {
  console.error('Fatal Section 2 UI error:', err);
  process.exit(1);
});
