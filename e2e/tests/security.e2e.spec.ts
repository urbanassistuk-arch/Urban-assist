import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import { APP_URLS, SEED, TEST_OTP, supabaseConfig } from '../support/env';
import {
  createAssignedBooking,
  deleteBooking,
  serviceClient,
} from '../support/fixtures';

// Adversarial probe suite: the repeatable version of "attack your own app".
// Each probe asserts an authorization boundary with a negative case — a
// logged-in caller reaching for something that is not theirs, or no caller at
// all. Probes 3 (PR2), 6 (PR1) and 7b (PR3) assert the post-hardening
// behaviour and fail on a stack without those migrations/limits; probes 1, 2,
// 4 and 5 hold on any stack and guard against regressions of older controls.
//
// Serial by config (workers: 1): probes share the seeded stack and the TOTP
// budget, so parallel execution would flake on rate limits.
test.describe('security probes', () => {
  // Probe 4 fixture: a live booking assigned to the SECOND provider, so the
  // seeded provider's complete call is genuinely cross-user.
  let admin: ReturnType<typeof serviceClient> | null = null;
  let foreignBookingId: string | null = null;

  test.beforeAll(async () => {
    admin = serviceClient();
    const fixture = await createAssignedBooking(admin, { providerId: SEED.secondProviderId });
    foreignBookingId = fixture.bookingId;
  });

  test.afterAll(async () => {
    if (admin && foreignBookingId) await deleteBooking(admin, foreignBookingId);
    await admin?.auth.signOut().catch(() => {});
  });

  // OTP pacing. GoTrue refuses a second SMS OTP to the same number inside its
  // max_frequency window (a few seconds on the CLI stack: "you can only request
  // this after N seconds"), and back-to-back probes reuse the seeded numbers.
  // A refused send still burns the app's own per-number budget (5 / 15 min,
  // counted before GoTrue is called), so window flakes plus their retries used
  // to exhaust it and probe 8's banned-user send got a 429 instead of reaching
  // GoTrue's user_banned check. Waiting out the window keeps every send real.
  // ponytail: fixed 7s gap; read the window from config if it ever grows.
  const OTP_GAP_MS = 7_000;
  const lastOtpSend = new Map<string, number>();
  // Keyed on the national number; direct GoTrue sends (probes 7, 8) share it.
  async function paceOtp(phone: string) {
    const wait = (lastOtpSend.get(phone) ?? 0) + OTP_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastOtpSend.set(phone, Date.now());
  }

  async function signInCustomer(page: import('@playwright/test').Page, national: string) {
    await page.goto(`${APP_URLS.customer}/login`);
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => {
      const el = document.getElementById('login-phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    });
    await page.getByLabel('Mobile phone number').fill(national);
    await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled();
    await paceOtp(national);
    await page.getByRole('button', { name: 'Send code' }).click();
    await page.getByLabel('Enter code').fill(TEST_OTP);
    await expect(page.getByRole('button', { name: 'Verify and continue' })).toBeEnabled();
    await page.getByRole('button', { name: 'Verify and continue' }).click();
    await expect(page).toHaveURL(`${APP_URLS.customer}/`);
  }

  async function signInProvider(page: import('@playwright/test').Page) {
    await page.goto(`${APP_URLS.provider}/login`);
    await page.waitForFunction(() => {
      const el = document.getElementById('phone');
      return el !== null && Object.keys(el).some((k) => k.startsWith('__react'));
    });
    await page.locator('#phone').fill(SEED.provider.phoneNational);
    await paceOtp(SEED.provider.phoneNational);
    await page.getByRole('button', { name: /send code/i }).click();
    await page.locator('#otp').fill(TEST_OTP);
    await page.getByRole('button', { name: 'Verify and continue' }).click();
    await expect(page).toHaveURL(new RegExp(`^${APP_URLS.provider}/?$`));
  }

  // Password login WITHOUT the TOTP step: the session cookie is aal1.
  async function aal1Login(
    page: import('@playwright/test').Page,
  ): Promise<import('@playwright/test').APIResponse> {
    return page.request.post(`${APP_URLS.admin}/api/auth/login`, {
      data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD },
    });
  }

  test('1 — aal1 admin session cannot read the bookings API', async ({ page }) => {
    const login = await aal1Login(page);
    expect(login.status()).toBe(200);
    const body = await login.json();
    // Fresh enrollment or pending challenge: either way the cookie is aal1.
    expect(body.mfa_required ?? body.mfa_enrollment_required).toBeTruthy();

    const res = await page.request.get(`${APP_URLS.admin}/api/bookings/export?limit=5`);
    // requireAdminRole throws mfa_required; the export route maps
    // unauthorized/mfa_required to 401 (see its catch block / getAuthErrorStatus).
    expect(res.status()).toBe(401);
    await expect(res.json()).resolves.toMatchObject({ error: 'mfa_required' });
  });

  test('2 — customer A can neither pay nor view customer B\u2019s booking', async ({ page }) => {
    await signInCustomer(page, SEED.customer.phoneNational);
    // Seeded DONE0002, owned by customer …04 — never by the signed-in …03.
    const otherId = 'e1000000-0000-4000-8000-000000000005';

    const pay = await page.request.post(`${APP_URLS.customer}/api/bookings/${otherId}/pay`);
    expect(pay.status()).toBe(404);
    // The route's own not-found body, not a Next 404 page for a mistyped path.
    await expect(pay.json()).resolves.toMatchObject({ error: 'not_found' });

    const view = await page.goto(`${APP_URLS.customer}/bookings/${otherId}`);
    // The route has a loading.tsx, so the shell streams with a 200 before
    // notFound() fires; the not-found page is the proof, and nothing of B's
    // booking (its short code) may appear in the document.
    const html = await page.content();
    expect(html).toContain('Page not found');
    expect(html).not.toContain('DONE0002');
    await expect(page.locator('h1')).toContainText(/not found/i);
  });

  test('2b — customer A cannot rate customer B’s completed chef booking', async ({ page }) => {
    const svc = serviceClient();
    const { data, error } = await svc
      .from('chef_bookings')
      .insert({
        customer_id: 'a0000000-0000-4000-8000-000000000004', // seeded customer B
        event_type: 'dinner_party',
        event_date: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
        guest_count: 6,
        address: 'security probe 2b',
        status: 'completed',
        quoted_price_pence: 20000,
      })
      .select('id')
      .single();
    if (error) throw error;
    try {
      await signInCustomer(page, SEED.customer.phoneNational);
      const res = await page.request.post(`${APP_URLS.customer}/api/chef-bookings/${data.id}/review`, {
        data: { rating: 1, comment: 'not my booking' },
      });
      expect(res.status()).toBe(404);
      await expect(res.json()).resolves.toMatchObject({ error: 'not_found' });
      const { count } = await svc
        .from('chef_reviews')
        .select('id', { count: 'exact', head: true })
        .eq('chef_booking_id', data.id);
      expect(count).toBe(0);
    } finally {
      await svc.from('chef_bookings').delete().eq('id', data.id);
    }
  });

  test('3 — forged booking totals via PostgREST are rejected (PR2)', async () => {
    const { url, anonKey } = supabaseConfig();
    test.skip(!anonKey, 'no local Supabase keys — local stack only');

    const authed = createClient(url, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await authed.auth.signInWithOtp({ phone: SEED.customer.phoneE164 });
    const { error: otpErr } = await authed.auth.verifyOtp({
      phone: SEED.customer.phoneE164,
      token: TEST_OTP,
      type: 'sms',
    });
    expect(otpErr).toBeNull();

    const { data: cat } = await authed
      .from('service_categories')
      .select('id')
      .limit(1)
      .maybeSingle();

    const { data, error } = await authed.from('bookings').insert({
      customer_id: SEED.customer.id,
      category_id: (cat as any)?.id,
      address_id: SEED.addressId,
      scheduled_at: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'completed',
      price_pence: 1,
      vat_pence: 0,
      total_pence: 1,
      payment_method: 'cash',
      provider_id: SEED.provider.id,
    });
    // Best-effort cleanup for a stack without the PR2 revoke (where the
    // insert succeeds and the assertion below fails): leave no forged row.
    if (!error && (data as any)?.[0]?.id && admin) {
      await deleteBooking(admin, (data as any)[0].id);
    }
    // INSERT is revoked for session clients; writes go through createBooking.
    expect(error?.code).toBe('42501');
  });

  test('4 — provider cannot complete a booking assigned to someone else', async ({ page }) => {
    await signInProvider(page);
    expect(foreignBookingId).toBeTruthy();

    const res = await page.request.post(
      `${APP_URLS.provider}/api/jobs/${foreignBookingId}/complete`,
      { multipart: { notes: 'probe attempt' } },
    );
    expect(res.status()).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ error: 'forbidden' });
  });

  test('4b — provider cannot attach a completion photo to someone else’s booking', async ({ page }) => {
    await signInProvider(page);
    expect(foreignBookingId).toBeTruthy();

    const res = await page.request.post(`${APP_URLS.provider}/api/jobs/${foreignBookingId}/photo`, {
      multipart: {
        client_event_id: '7a2d3e4f-0000-4000-8000-0000000000aa',
        photo: { name: 'probe.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('probe') },
      },
    });
    expect(res.status()).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ error: 'forbidden' });
  });

  test('5 — unauthenticated requests never reach a protected handler', async ({ request }) => {
    const id = 'b0000000-0000-4000-8000-000000000001';
    const responses = await Promise.all([
      // POST: the route has no GET, and a 405 proves nothing about auth.
      request.post(`${APP_URLS.customer}/api/bookings`, { data: {} }),
      request.post(`${APP_URLS.customer}/api/quote`, { data: {} }),
      request.post(`${APP_URLS.customer}/api/bookings/${id}/pay`),
      request.patch(`${APP_URLS.provider}/api/offers/${id}`, { data: { accept: true } }),
      request.patch(`${APP_URLS.provider}/api/jobs/${id}/status`, {
        data: { status: 'arrived' },
      }),
      request.get(`${APP_URLS.admin}/api/bookings/export`),
    ]);
    for (const res of responses) {
      expect(res.status()).not.toBe(200);
      expect([401, 403]).toContain(res.status());
    }
  });

  test('6 — repeated wrong TOTP codes are rate-limited (PR1)', async ({ page }) => {
    const login = await aal1Login(page);
    expect(login.status()).toBe(200);

    // The factor id is bogus on purpose: the limiter runs before the
    // challenge, so attempts 1–5 fail as 400 and the 6th must be 429.
    const statuses: number[] = [];
    for (let i = 0; i < 8 && !statuses.includes(429); i++) {
      const res = await page.request.post(`${APP_URLS.admin}/api/auth/mfa/verify`, {
        data: { factor_id: 'probe-factor', code: '000000' },
      });
      statuses.push(res.status());
    }
    expect(statuses).toContain(429);
    expect(statuses.every((s) => s === 400 || s === 429)).toBe(true);
    // Fresh server (CI): exactly five 400s then the 429. Locally a re-run
    // inside the 15-minute window may 429 sooner, which is still a pass.
    if (process.env.CI) expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
    else expect(statuses.length).toBeLessThanOrEqual(6);
  });

  test('7 — wrong-MIME avatar upload is rejected at the storage layer (PR3)', async () => {
    const { url, anonKey } = supabaseConfig();
    test.skip(!anonKey, 'no local Supabase keys — local stack only');

    const html = new Blob(['<h1>not an image</h1>'], { type: 'text/html' });

    // Baseline, true before and after: a logged-out client fails RLS.
    const anon = createClient(url, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const anonRes = await anon.storage
      .from('avatars')
      .upload(`${SEED.provider.id}/probe-anon.html`, html, {
        contentType: 'text/html',
        upsert: true,
      });
    expect(anonRes.error).not.toBeNull();

    // The PR3 assertion: an authenticated owner uploading text/html must fail
    // the bucket MIME allowlist, not land a serveable object.
    const authed = createClient(url, anonKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await paceOtp(SEED.provider.phoneNational);
    await authed.auth.signInWithOtp({ phone: SEED.provider.phoneE164 });
    const { error: otpErr } = await authed.auth.verifyOtp({
      phone: SEED.provider.phoneE164,
      token: TEST_OTP,
      type: 'sms',
    });
    expect(otpErr).toBeNull();

    // Positive path: the owner CAN put a real image in the same folder, so the
    // rejection below is the MIME allowlist, not RLS or a bad path.
    const okPath = `${SEED.provider.id}/probe-${Date.now()}.png`;
    const ok = await authed.storage
      .from('avatars')
      .upload(okPath, new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }), {
        contentType: 'image/png',
        upsert: true,
      });
    expect(ok.error).toBeNull();
    if (admin) await admin.storage.from('avatars').remove([okPath]);

    const path = `${SEED.provider.id}/probe-${Date.now()}.html`;
    const res = await authed.storage
      .from('avatars')
      .upload(path, html, { contentType: 'text/html', upsert: true });
    if (!res.error && admin) {
      await admin.storage.from('avatars').remove([path]);
    }
    expect(res.error?.message ?? '').toMatch(/mime/i);
  });

  test('8 — a blocked provider loses their session and cannot sign back in (PR1)', async ({ page }) => {
    test.skip(!admin, 'no local Supabase keys — local stack only');
    const svc = admin!;

    // The e2e super admin (global-setup) is the actor; profiles.email is
    // service-role readable.
    const { data: actor } = await svc
      .from('profiles')
      .select('id')
      .eq('email', String(process.env.E2E_ADMIN_EMAIL).toLowerCase())
      .single();
    expect(actor?.id).toBeTruthy();

    await signInProvider(page);

    const setBlocked = async (blocked: boolean) => {
      const { error } = await svc.rpc('admin_set_provider_blocked', {
        p_provider_id: SEED.provider.id,
        p_is_blocked: blocked,
        p_reason: 'security probe 8',
        p_actor_user_id: actor!.id,
      });
      if (error) throw error;
      // Same two-step the admin app performs (lib/admin-ban.ts).
      const ban = await svc.auth.admin.updateUserById(SEED.provider.id, {
        ban_duration: blocked ? '876000h' : 'none',
      });
      if (ban.error) throw ban.error;
    };

    try {
      await setBlocked(true);

      // Page: the existing cookie no longer yields a user (session deleted +
      // banned), so a protected route bounces to login.
      await page.goto(`${APP_URLS.provider}/jobs`);
      await expect(page).toHaveURL(new RegExp(`^${APP_URLS.provider}/login`));

      // API: /api/* is outside the proxy; the handler's own getUser fails.
      const res = await page.request.patch(
        `${APP_URLS.provider}/api/jobs/b0000000-0000-4000-8000-000000000001/status`,
        { data: { status: 'arrived' } },
      );
      expect([401, 403]).toContain(res.status());

      // Sign-in: no new session for a banned user. Asserted against GoTrue
      // directly (as probe 7 does): GoTrue's ban check is at token issue, so
      // depending on version it refuses the send OR the verify with
      // user_banned. Going through /api/auth/start would also spend the app's
      // 5/15min per-number OTP budget, which this suite cannot afford.
      const { url, anonKey } = supabaseConfig();
      const banned = createClient(url, anonKey!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await paceOtp(SEED.provider.phoneNational);
      const send = await banned.auth.signInWithOtp({ phone: SEED.provider.phoneE164 });
      if (send.error) {
        expect(send.error.code).toBe('user_banned');
      } else {
        const verify = await banned.auth.verifyOtp({
          phone: SEED.provider.phoneE164,
          token: TEST_OTP,
          type: 'sms',
        });
        expect(verify.data.session).toBeNull();
        expect(verify.error?.code).toBe('user_banned');
      }
    } finally {
      await setBlocked(false);
    }
  });
});
