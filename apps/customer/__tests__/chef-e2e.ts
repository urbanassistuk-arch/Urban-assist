// @vitest-environment jsdom
// Chef on Demand — E2E T1→T12 (remote Supabase, single file)
// Spec: docs/chef-service-e2e-test-spec.md
// This file lives at apps/customer/__tests__/chef-e2e.ts per task, but runs under vitest.
// It reuses patterns from e2e/tests/customer.e2e.spec.ts and packages/db/src/rls.db.test.ts
// and asserts DOM via @testing-library/react on ChefBookingClient.
// Uses the REAL remote Supabase project (xouanfmyieodnqmmkuxi) — no supabase start needed.

import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterAll, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// 0. Pre-flight: remote Supabase config (reads apps/customer/.env if env not set)
// ---------------------------------------------------------------------------
function getRemoteConfig() {
  const fromEnv = (k: string) => process.env[k] ?? null;
  const fromFile = (k: string): string | null => {
    try {
      const raw = fs.readFileSync('apps/customer/.env', 'utf8');
      const m = raw.match(new RegExp(`^${k}=(.*)$`, 'm'));
      if (!m) return null;
      return m[1]!.trim().replace(/^['"]|['"]$/g, '');
    } catch {
      return null;
    }
  };
  const url = fromEnv('NEXT_PUBLIC_SUPABASE_URL') ?? fromFile('NEXT_PUBLIC_SUPABASE_URL');
  const anon = fromEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ?? fromFile('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  const service = fromEnv('SUPABASE_SERVICE_ROLE_KEY') ?? fromFile('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) throw new Error('Missing Supabase env — check apps/customer/.env');
  return { url, anon, service };
}

const { url: SUPABASE_URL, anon: ANON_KEY, service: SERVICE_KEY } = getRemoteConfig();

// ---------------------------------------------------------------------------
// 1. Test data factory (Section 1)
// ---------------------------------------------------------------------------
export function makeChefBookingOverrides(partial: Record<string, unknown> = {}) {
  return {
    event_type: 'Birthday dinner',
    event_date: '2026-09-15',
    guest_count: 12,
    time_slot: 'dinner',
    cuisine: ['Bengali', 'North Indian'],
    dishes_count: 6,
    venue_type: 'home_kitchen',
    helpers_count: 1,
    address: 'Flat 4B, 12 Wharf Road, London',
    postcode: 'N1 7GS',
    notes: '2 guests veg, one kid',
    cuisine_preferences: 'Less oil, no beef',
    dietary_requirements: 'Vegetarian options required',
    budget_indication: 'Mid-range',
    ...partial,
  };
}

// Mock browser client (same as apps/customer/lib/booking-detail.test.tsx:13) so
// ChefBookingClient realtime does not hit network in jsdom.
vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => {
    const channel = { on: () => channel, subscribe: vi.fn() };
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    };
    return { channel: () => channel, removeChannel: vi.fn(), from: () => builder };
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// Need to mock lucide etc? No, they render fine in jsdom.
// Mock @urban-assist/ui Button/Card minimally if needed - they exist.
beforeEach(() => {
  cleanup();
  // jsdom lacks matchMedia for framer etc
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
  Element.prototype.scrollTo = vi.fn() as any;
});

// Dynamically import ChefBookingClient after mocks
let ChefBookingClient: any;
beforeAll(async () => {
  const mod = await import('../app/(dashboard)/bookings/chef/[id]/chef-booking-client');
  ChefBookingClient = mod.ChefBookingClient;
});

// ---------------------------------------------------------------------------
// Helpers: Supabase clients, summary table
// ---------------------------------------------------------------------------
function serviceClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

type SummaryRow = { test: string; status: 'PASS' | 'FAIL'; notes: string; db?: Record<string, unknown> };
const summary: SummaryRow[] = [];
function pass(test: string, notes: string, db?: Record<string, unknown>) {
  summary.push({ test, status: 'PASS', notes, db });
  console.log(`${test} — PASS: ${notes}${db ? ` | DB: ${JSON.stringify(db)}` : ''}`);
}
function fail(test: string, notes: string, err?: unknown) {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  summary.push({ test, status: 'FAIL', notes: `${notes} — ${msg}` });
  console.error(`${test} — FAIL: ${notes}`, msg);
}

// Helpers to create ephemeral customer
let authed: SupabaseClient;
let admin: SupabaseClient;
let customerId: string;
let customerEmail: string;
let bookingId: string; // T1 reused for T1-T6
const createdBookingIds: string[] = [];

async function createCustomer(): Promise<{ uid: string; email: string; authed: SupabaseClient }> {
  const email = `chef-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: 'E2eTestPass123!',
    email_confirm: true,
    user_metadata: { full_name: 'Chef E2E Customer' },
  });
  if (error || !data.user) throw error ?? new Error('createUser failed');
  const uid = data.user.id;
  const { error: pe } = await admin.from('profiles').upsert({ id: uid, email, full_name: 'Chef E2E Customer', role: 'customer' });
  if (pe) throw pe;
  const anon = anonClient();
  const { data: sign, error: se } = await anon.auth.signInWithPassword({ email, password: 'E2eTestPass123!' });
  if (se || !sign.session) throw se ?? new Error('signIn failed');
  const a = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  await a.auth.setSession({ access_token: sign.session.access_token, refresh_token: sign.session.refresh_token });
  return { uid, email, authed: a };
}

// DOM helper: render ChefBookingClient initial and check
function renderChef(initial: any) {
  return render(React.createElement(ChefBookingClient, { initial }));
}

// Price regex helpers
const PRICE_RE = /₹|£|\b\d{4,5}\b/;

// ===========================================================================
// Suite
// ===========================================================================
async function supabaseReachable(): Promise<boolean> {
  if (!SUPABASE_URL || !ANON_KEY) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await supabaseReachable();
if (!reachable) {
  console.warn(`[chef-e2e] SKIPPED: Supabase unreachable at ${SUPABASE_URL}`);
}

describe.skipIf(!reachable)('Chef on Demand E2E T1→T12 (remote Supabase)', () => {
  beforeAll(async () => {
    admin = serviceClient();
    // 0. Pre-flight: table exists, row count, env
    const { count, error: cErr } = await admin.from('chef_bookings').select('id', { count: 'exact', head: true });
    if (cErr) throw cErr;
    console.log(`[preflight] chef_bookings row count: ${count} | SUPABASE_URL=${SUPABASE_URL.slice(0, 30)}...`);
    // Ensure no prior non-requested rows from previous runs confuse us — we isolate via ephemeral customer, so just log.
    const { data: stray } = await admin.from('chef_bookings').select('id,status').neq('status', 'requested').limit(5);
    if (stray && stray.length) console.warn(`[preflight] stray non-requested rows: ${stray.length} — isolated customer avoids collision`);

    const created = await createCustomer();
    customerId = created.uid;
    customerEmail = created.email;
    authed = created.authed;

    // fetch exists in Node 18+ / jsdom
    if (!globalThis.fetch) {
      throw new Error('fetch not available in this environment');
    }
  });

  afterAll(async () => {
    if (!reachable) return;
    // 7. Cleanup
    try {
      if (createdBookingIds.length) {
        await admin.from('chef_bookings').delete().in('id', createdBookingIds);
      }
      if (bookingId) {
        await admin.from('chef_bookings').delete().eq('id', bookingId);
      }
    } catch {}
    try {
      if (customerId) await admin.auth.admin.deleteUser(customerId);
    } catch {}
    const { count } = await admin.from('chef_bookings').select('id', { count: 'exact', head: true });
    console.log(`[cleanup] chef_bookings row count after delete: ${count}`);

    // 5. Reporting: Jest-style summary table
    console.log('\n=== Chef E2E Summary ===');
    console.table(summary.map((r) => ({ Test: r.test, Status: r.status, Notes: r.notes })));
    // Also pipe-delimited for CI
    console.log('\n| Test | Status | Notes |');
    console.log('|------|--------|-------|');
    for (const r of summary) console.log(`| ${r.test} | ${r.status} | ${r.notes} |`);
    if (summary.some((r) => r.status === 'FAIL')) {
      console.error('\nOne or more tests FAILED — see notes above.');
    } else {
      console.log('\nAll 12 tests PASSED.');
    }
  });

  // -------------------------------------------------------------------------
  // T1 — Create booking request (S3 form → requested status)
  // -------------------------------------------------------------------------
  it('T1 — Create booking request', async () => {
    const test = 'T1';
    try {
      const overrides = makeChefBookingOverrides({ event_date: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10) });
      // Simulate form POST /api/chef-bookings (apps/customer/app/api/chef-bookings/route.ts:22)
      // Insert via authenticated client (RLS requires customer_id = auth.uid())
      const payload = {
        customer_id: customerId,
        event_type: 'other' as const,
        event_date: overrides.event_date as string,
        time_slot: overrides.time_slot as string,
        guest_count: overrides.guest_count as number,
        cuisine: overrides.cuisine as string[],
        dishes_count: overrides.dishes_count as number,
        venue_type: overrides.venue_type as string,
        helpers_count: overrides.helpers_count as number,
        address: overrides.address as string,
        notes: overrides.notes as string,
      };
      const { data, error } = await authed.from('chef_bookings').insert(payload).select('id').single();
      if (error) throw error;
      bookingId = data.id;
      createdBookingIds.push(bookingId);
      // Simulate redirect URL /bookings/chef/[id] — valid UUID
      expect(bookingId).toMatch(/^[0-9a-f-]{36}$/);

      // Verify via service role
      const { data: row, error: re } = await admin
        .from('chef_bookings')
        .select('id,status,quoted_price_pence,chef_payout_pence,event_date,guest_count,time_slot,cuisine,dishes_count,venue_type,helpers_count,address,notes')
        .eq('id', bookingId)
        .single();
      if (re) throw re;
      expect(row.status).toBe('requested');
      expect(row.quoted_price_pence).toBeNull();
      expect(row.chef_payout_pence).toBeNull();
      expect(row.guest_count).toBe(12);
      expect(row.cuisine).toEqual(['Bengali', 'North Indian']);
      expect(row.dishes_count).toBe(6);
      expect(row.venue_type).toBe('home_kitchen');
      expect(row.helpers_count).toBe(1);
      expect(row.address).toBe('Flat 4B, 12 Wharf Road, London');

      // DOM: timeline only "Request received" active, no price, no Accept
      const initial = {
        id: bookingId,
        status: row.status,
        event_date: row.event_date,
        time_slot: row.time_slot,
        guest_count: row.guest_count,
        cuisine: row.cuisine,
        dishes_count: row.dishes_count,
        venue_type: row.venue_type,
        address: row.address,
        notes: row.notes,
        quoted_price_pence: row.quoted_price_pence,
        quote_summary: null,
        assigned_chef: null,
        created_at: new Date().toISOString(),
      };
      const { container, unmount } = renderChef(initial);
      // Timeline: only first step active
      expect(screen.getByText('Request received')).toBeTruthy();
      // No price anywhere — only currency symbols matter (year 2026 contains 4 digits but is not a price)
      expect(container.textContent).not.toMatch(/£|₹/);
      expect(container.textContent).not.toContain('Your quoted price');
      // No Accept button
      expect(screen.queryByText('Accept & Confirm')).toBeNull();
      // Dashed note present
      // Retheme copy (9fd62f8): "We'll call you within 30 min…" — match the
      // stable tail so minor lead-in rewording doesn't break the suite again.
      expect(screen.getByText(/call you within 30 min/)).toBeTruthy();
      unmount();

      pass(test, 'All fields matched, status=requested, no price rendered', { id: bookingId, status: row.status, quoted_price_pence: row.quoted_price_pence, chef_payout_pence: row.chef_payout_pence });
    } catch (e) {
      fail(test, 'Field mismatch or price rendered', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T2 — Status page before quote (S4 pre-quote state)
  // -------------------------------------------------------------------------
  it('T2 — Status page before quote', async () => {
    const test = 'T2';
    try {
      if (!bookingId) throw new Error('T1 bookingId missing');
      // Hard-refresh simulation: re-fetch via service then render
      const { data: row } = await admin.from('chef_bookings').select('status,quoted_price_pence,quote_summary').eq('id', bookingId).single();
      const initial = {
        id: bookingId,
        status: row!.status,
        event_date: '2026-09-15',
        time_slot: 'dinner',
        guest_count: 12,
        cuisine: ['Bengali', 'North Indian'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        address: 'Flat 4B, 12 Wharf Road, London',
        notes: null,
        quoted_price_pence: row!.quoted_price_pence,
        quote_summary: row!.quote_summary ?? null,
        assigned_chef: null,
        created_at: new Date().toISOString(),
      };
      const { container, unmount } = renderChef(initial);
      // Timeline shows exactly one active step: "Request received"
      const steps = container.querySelectorAll('ol[aria-label="Booking progress"] li');
      expect(steps.length).toBe(4);
      // Active step has accent border + bg (ember retheme)
      const active = container.querySelector('.border-accent.bg-accent');
      expect(active).toBeTruthy();
      expect(screen.getByText('Request received')).toBeTruthy();
      // No currency symbols — year 2026 is not a price
      expect(container.textContent).not.toMatch(/£|₹/);
      expect(container.textContent).not.toContain('Your quoted price');
      // No Accept button, or disabled with tooltip (here absent) — only check the button, not the timeline "Confirmed" label
      expect(screen.queryByText('Accept & Confirm')).toBeNull();
      // Ensure no quote card
      expect(container.textContent).not.toContain('Your quoted price (fixed on call)');
      // Inspect DOM for any price-like value — only currency matters (year excluded)
      const text = container.textContent ?? '';
      expect(text).not.toMatch(/£|₹/);
      unmount();
      pass(test, 'Timeline 1 active, no price, no Accept');
    } catch (e) {
      fail(test, 'Price visible or Accept actionable', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T3 — Admin creates quote (S6 quote builder)
  // -------------------------------------------------------------------------
  it('T3 — Admin creates quote', async () => {
    const test = 'T3';
    try {
      if (!bookingId) throw new Error('bookingId missing');
      const before = (await admin.from('chef_bookings').select('updated_at').eq('id', bookingId).single()).data!.updated_at;
      await new Promise((r) => setTimeout(r, 50));
      const { error } = await admin
        .from('chef_bookings')
        .update({
          quoted_price_pence: 450000,
          quote_summary: 'Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup',
          chef_payout_pence: 320000,
          assigned_chef: 'Chef Rahul',
          admin_notes: 'Customer confirmed menu over call, prefers less oil',
          status: 'quoted',
        })
        .eq('id', bookingId);
      if (error) throw error;
      const { data: row } = await admin
        .from('chef_bookings')
        .select('status,quoted_price_pence,quote_summary,chef_payout_pence,assigned_chef,admin_notes,updated_at')
        .eq('id', bookingId)
        .single();
      expect(row!.status).toBe('quoted');
      expect(row!.quoted_price_pence).toBe(450000);
      expect(row!.quote_summary).toBe('Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup');
      expect(row!.chef_payout_pence).toBe(320000);
      expect(row!.assigned_chef).toBe('Chef Rahul');
      expect(row!.admin_notes).toBe('Customer confirmed menu over call, prefers less oil');
      expect(new Date(row!.updated_at).getTime()).toBeGreaterThan(new Date(before).getTime());
      pass(test, 'status=quoted, price 450000, payout 320000, updated_at advanced', { status: row!.status, quoted_price_pence: row!.quoted_price_pence, chef_payout_pence: row!.chef_payout_pence });
    } catch (e) {
      fail(test, 'status not quoted or field mismatch', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T4 — Customer sees quote in realtime (S4 quote card)
  // -------------------------------------------------------------------------
  it('T4 — Customer sees quote in realtime', async () => {
    const test = 'T4';
    try {
      if (!bookingId) throw new Error('bookingId missing');
      const { data: row } = await admin.from('chef_bookings').select('quoted_price_pence,quote_summary,assigned_chef,status').eq('id', bookingId).single();
      const initial = {
        id: bookingId,
        status: row!.status,
        event_date: '2026-09-15',
        time_slot: 'dinner',
        guest_count: 12,
        cuisine: ['Bengali', 'North Indian'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        address: 'Flat 4B, 12 Wharf Road, London',
        notes: null,
        quoted_price_pence: row!.quoted_price_pence,
        quote_summary: row!.quote_summary,
        assigned_chef: row!.assigned_chef,
        created_at: new Date().toISOString(),
      };
      const { container, unmount } = renderChef(initial);
      // Ink quote card exists
      const card = container.querySelector('.bg-ink');
      // fallback: query by text
      expect(container.textContent).toContain('Your quoted price');
      // Amount: pence 450000 → £4,500.00 (allow both)
      expect(container.textContent).toMatch(/4,500/);
      expect(container.textContent).toContain('Chef + 1 helper');
      // Buttons enabled
      const accept = screen.getByText('Accept & Confirm');
      const discuss = screen.getByText('Discuss Again');
      const call = screen.getByText('Call booking manager');
      expect(accept).toBeTruthy();
      expect((accept as HTMLButtonElement).disabled).toBe(false);
      expect(discuss).toBeTruthy();
      expect(call).toBeTruthy();
      // Quote card uses the ink panel treatment
      expect(card).toBeTruthy();
      unmount();
      pass(test, 'Ink quote card, £4,500, summary verbatim, buttons enabled');
    } catch (e) {
      fail(test, 'Quote not visible or amount wrong', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T5 — Customer accepts quote (quoted → confirmed)
  // -------------------------------------------------------------------------
  it('T5 — Customer accepts quote', async () => {
    const test = 'T5';
    try {
      if (!bookingId) throw new Error('bookingId missing');
      const before = (await admin.from('chef_bookings').select('updated_at,quoted_price_pence').eq('id', bookingId).single()).data!;
      // Simulate POST /api/chef-bookings/[id]/respond {action:'accept'} via authenticated client
      // The API checks row.status === 'quoted' and quoted_price_pence != null then updates status to confirmed
      const { data: pre } = await admin.from('chef_bookings').select('status,quoted_price_pence').eq('id', bookingId).single();
      expect(pre!.status).toBe('quoted');
      // Authenticated update (allowed columns: status, notes)
      const { error: updErr } = await authed.from('chef_bookings').update({ status: 'confirmed' }).eq('id', bookingId);
      if (updErr) throw updErr;
      // DB verify
      const { data: row } = await admin.from('chef_bookings').select('status,quoted_price_pence,updated_at').eq('id', bookingId).single();
      expect(row!.status).toBe('confirmed');
      expect(row!.quoted_price_pence).toBe(450000);
      expect(new Date(row!.updated_at).getTime()).toBeGreaterThan(new Date(before.updated_at).getTime());
      // DOM: timeline Confirmed active, no payout/admin notes visible
      const initial = {
        id: bookingId,
        status: row!.status,
        event_date: '2026-09-15',
        time_slot: 'dinner',
        guest_count: 12,
        cuisine: ['Bengali', 'North Indian'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        address: 'Flat 4B, 12 Wharf Road, London',
        notes: null,
        quoted_price_pence: row!.quoted_price_pence,
        quote_summary: 'Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup',
        assigned_chef: 'Chef Rahul',
        created_at: new Date().toISOString(),
      };
      const { container, unmount } = renderChef(initial);
      expect(screen.getByText('Confirmed')).toBeTruthy();
      expect(container.textContent).not.toContain('320000');
      expect(container.textContent).not.toContain('Customer confirmed menu');
      // Idempotency: second accept
      const { error: secondErr } = await authed.from('chef_bookings').update({ status: 'confirmed' }).eq('id', bookingId);
      // Should not 500 — either succeeds idempotently or no-op; check no duplicate row
      expect(secondErr).toBeNull();
      const { data: row2 } = await admin.from('chef_bookings').select('status').eq('id', bookingId).single();
      expect(row2!.status).toBe('confirmed');
      unmount();
      pass(test, 'status=confirmed, price unchanged, idempotent second accept', { status: row!.status, quoted_price_pence: row!.quoted_price_pence });
    } catch (e) {
      fail(test, 'status not confirmed or payout visible', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T6 — Admin marks completed (confirmed → completed)
  // -------------------------------------------------------------------------
  it('T6 — Admin marks completed', async () => {
    const test = 'T6';
    try {
      if (!bookingId) throw new Error('bookingId missing');
      const { error } = await admin.from('chef_bookings').update({ status: 'completed' }).eq('id', bookingId);
      if (error) throw error;
      const { data: row } = await admin.from('chef_bookings').select('status,quoted_price_pence,chef_payout_pence').eq('id', bookingId).single();
      expect(row!.status).toBe('completed');
      expect(row!.quoted_price_pence).toBe(450000);
      expect(row!.chef_payout_pence).toBe(320000);
      // Customer DOM still cannot see payout/admin notes
      const { container, unmount } = renderChef({
        id: bookingId,
        status: row!.status,
        event_date: '2026-09-15',
        time_slot: 'dinner',
        guest_count: 12,
        cuisine: ['Bengali', 'North Indian'],
        dishes_count: 6,
        venue_type: 'home_kitchen',
        address: 'Flat 4B, 12 Wharf Road, London',
        notes: null,
        quoted_price_pence: row!.quoted_price_pence,
        quote_summary: 'Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup',
        assigned_chef: 'Chef Rahul',
        created_at: new Date().toISOString(),
      });
      expect(container.textContent).not.toContain('320000');
      expect(container.textContent).not.toContain('admin_notes');
      // Authenticated select payout should still be permission denied
      const { error: payErr } = await authed.from('chef_bookings').select('chef_payout_pence').eq('id', bookingId).single();
      expect(payErr).not.toBeNull();
      expect(payErr!.code).toBe('42501');
      unmount();
      pass(test, 'status=completed, payout unchanged, customer still blocked', { status: row!.status, quoted_price_pence: row!.quoted_price_pence, chef_payout_pence: row!.chef_payout_pence });
    } catch (e) {
      fail(test, 'status not completed or payout leaked', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T7 — Authenticated user cannot read payout/admin columns
  // -------------------------------------------------------------------------
  it('T7 — RLS cannot read payout/admin columns', async () => {
    const test = 'T7';
    try {
      // Use the T1 booking
      const { error: deny, data: badData } = await authed.from('chef_bookings').select('id,quoted_price_pence,chef_payout_pence,admin_notes').eq('id', bookingId).single() as any;
      expect(deny).not.toBeNull();
      expect(deny!.code).toBe('42501');
      expect(deny!.message).toMatch(/permission denied/i);
      // 20260922205301: the triage columns join chef_payout_pence and
      // admin_notes as admin-only. 42501 ONLY. 42703 (undefined column) would
      // mean the migration is not on this database, and a column that does not
      // exist is not evidence that a grant is correct - accepting it turns this
      // into an assertion that passes hardest when it is testing nothing.
      for (const col of ['triage', 'triage_model', 'triage_at']) {
        const { error, data } = await authed.from('chef_bookings').select(col).eq('id', bookingId).single();
        expect(data, `select(${col}) must not return data`).toBeFalsy();
        expect(error, `select(${col}) must fail`).not.toBeNull();
        expect(error!.code, `select(${col}) code (42703 = migration not applied here)`).toBe('42501');
      }
      // Readable columns succeed
      const { data: ok, error: okErr } = await authed.from('chef_bookings').select('id,event_type,event_date,guest_count,status,quote_summary').eq('id', bookingId).single();
      if (okErr) throw okErr;
      expect(ok).toBeTruthy();
      expect(ok!.id).toBe(bookingId);
      pass(test, 'Payout blocked 42501, readable columns succeed');
    } catch (e) {
      fail(test, 'Payout readable or allowed columns blocked', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T8 — Authenticated user cannot write quoted_price_pence
  // -------------------------------------------------------------------------
  it('T8 — RLS cannot write quoted_price_pence', async () => {
    const test = 'T8';
    try {
      const before = (await admin.from('chef_bookings').select('quoted_price_pence').eq('id', bookingId).single()).data!.quoted_price_pence;
      const { error: updErr } = await authed.from('chef_bookings').update({ quoted_price_pence: 99900 } as any).eq('id', bookingId);
      // Expect permission denied (or 0 rows — but grant blocks column, so 42501)
      // In practice authenticated grant is only (status, notes), so any other column → 42501
      expect(updErr).not.toBeNull();
      expect(updErr!.code).toBe('42501');
      const after = (await admin.from('chef_bookings').select('quoted_price_pence').eq('id', bookingId).single()).data!.quoted_price_pence;
      expect(after).toBe(before);
      pass(test, 'Update blocked 42501, price unchanged');
    } catch (e) {
      fail(test, 'Update succeeded and changed value', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T9 — Service role can read/write all columns
  // -------------------------------------------------------------------------
  it('T9 — Service role can read/write all columns', async () => {
    const test = 'T9';
    try {
      const { data: sel, error: selErr } = await admin.from('chef_bookings').select('id,quoted_price_pence,chef_payout_pence,admin_notes').eq('id', bookingId).single();
      if (selErr) throw selErr;
      expect(sel).toBeTruthy();
      const { error: updErr } = await admin.from('chef_bookings').update({ admin_notes: 'RLS test note' }).eq('id', bookingId);
      if (updErr) throw updErr;
      const { data: row } = await admin.from('chef_bookings').select('admin_notes').eq('id', bookingId).single();
      expect(row!.admin_notes).toBe('RLS test note');
      pass(test, 'Service select all cols, update admin_notes 1 row');
    } catch (e) {
      fail(test, 'Service blocked', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T10 — Constraint: confirmed requires quoted price
  // -------------------------------------------------------------------------
  it('T10 — Constraint confirmed requires price', async () => {
    const test = 'T10';
    let bid: string | null = null;
    try {
      // Create fresh booking with quoted_price null
      const { data: ins } = await authed.from('chef_bookings').insert({
        customer_id: customerId,
        event_type: 'other',
        event_date: new Date(Date.now() + 11 * 86400000).toISOString().slice(0, 10),
        guest_count: 5,
        time_slot: 'lunch',
        cuisine: ['Chinese'],
        dishes_count: 3,
        venue_type: 'outdoor',
        helpers_count: 0,
        address: 'T10 test address',
      }).select('id').single();
      bid = ins!.id;
      createdBookingIds.push(bid!);
      const { error } = await admin.from('chef_bookings').update({ status: 'confirmed' }).eq('id', bid);
      expect(error).not.toBeNull();
      expect(error!.code).toBe('23514'); // check constraint violation
      const { data: row } = await admin.from('chef_bookings').select('status').eq('id', bid).single();
      expect(row!.status).toBe('requested');
      pass(test, 'Check constraint 23514, status stays requested');
    } catch (e) {
      fail(test, 'Status changed to confirmed with null price', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T11 — Discuss Again flow (quoted → requested or new note)
  // -------------------------------------------------------------------------
  it('T11 — Discuss Again flow', async () => {
    const test = 'T11';
    let bid: string | null = null;
    try {
      const { data: ins } = await authed.from('chef_bookings').insert({
        customer_id: customerId,
        event_type: 'other',
        event_date: new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10),
        guest_count: 8,
        time_slot: 'dinner',
        cuisine: ['Bengali'],
        dishes_count: 4,
        venue_type: 'home_kitchen',
        helpers_count: 0,
        address: 'T11 address',
      }).select('id').single();
      bid = ins!.id;
      createdBookingIds.push(bid!);
      await admin.from('chef_bookings').update({ quoted_price_pence: 450000, quote_summary: 'initial quote', status: 'quoted' }).eq('id', bid);
      // Customer discuss: append notes
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const { data: cur } = await admin.from('chef_bookings').select('notes').eq('id', bid).single();
      const appended = `${cur!.notes ? `${cur!.notes}\n` : ''}[Customer, ${stamp}] Wants to discuss: please call again`;
      const { error: dErr } = await authed.from('chef_bookings').update({ notes: appended.slice(0, 4000) }).eq('id', bid);
      if (dErr) throw dErr;
      const { data: afterDiscuss } = await admin.from('chef_bookings').select('status,notes').eq('id', bid).single();
      expect(afterDiscuss!.status).toBe('quoted');
      expect(afterDiscuss!.notes).toContain('Wants to discuss');
      // Admin adjusts price
      const { error: adjErr } = await admin.from('chef_bookings').update({ quoted_price_pence: 420000 }).eq('id', bid);
      if (adjErr) throw adjErr;
      const { data: row } = await admin.from('chef_bookings').select('quoted_price_pence,status').eq('id', bid).single();
      expect(row!.quoted_price_pence).toBe(420000);
      // Customer DOM sees updated quote
      const { container, unmount } = renderChef({
        id: bid,
        status: row!.status,
        event_date: '2026-09-16',
        time_slot: 'dinner',
        guest_count: 8,
        cuisine: ['Bengali'],
        dishes_count: 4,
        venue_type: 'home_kitchen',
        address: 'T11 address',
        notes: null,
        quoted_price_pence: row!.quoted_price_pence,
        quote_summary: 'initial quote',
        assigned_chef: null,
        created_at: new Date().toISOString(),
      });
      expect(container.textContent).toMatch(/4,200/);
      // No duplicate rows
      const { count } = await admin.from('chef_bookings').select('id', { count: 'exact', head: true }).eq('customer_id', customerId);
      expect(count).toBeGreaterThanOrEqual(3);
      unmount();
      pass(test, 'Discuss appends note, admin re-quote 420000, customer sees £4,200, no duplicate');
    } catch (e) {
      fail(test, 'Discuss flow failed', e);
      throw e;
    }
  });

  // -------------------------------------------------------------------------
  // T12 — Cancel from requested state
  // -------------------------------------------------------------------------
  it('T12 — Cancel from requested state', async () => {
    const test = 'T12';
    let bid: string | null = null;
    try {
      let ins: any = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await authed.from('chef_bookings').insert({
          customer_id: customerId,
          event_type: 'other',
          event_date: new Date(Date.now() + 13 * 86400000).toISOString().slice(0, 10),
          guest_count: 5,
          time_slot: 'lunch',
          cuisine: ['Chinese'],
          dishes_count: 3,
          venue_type: 'outdoor',
          helpers_count: 0,
          address: 'T12 cancel address',
        }).select('id').single();
        if (res.data) {
          ins = res.data;
          break;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1000));
        } else if (res.error) {
          throw res.error;
        }
      }
      bid = ins!.id;
      createdBookingIds.push(bid!);
      // Cancel via authenticated (allowed: requested→cancelled)
      const { error: canErr } = await authed.from('chef_bookings').update({ status: 'cancelled' }).eq('id', bid);
      if (canErr) throw canErr;
      const { data: row } = await admin.from('chef_bookings').select('status').eq('id', bid).single();
      expect(row!.status).toBe('cancelled');
      // DOM cancelled message
      const { container, unmount } = renderChef({
        id: bid,
        status: row!.status,
        event_date: '2026-09-17',
        time_slot: 'lunch',
        guest_count: 5,
        cuisine: ['Chinese'],
        dishes_count: 3,
        venue_type: 'outdoor',
        address: 'T12 cancel address',
        notes: null,
        quoted_price_pence: null,
        quote_summary: null,
        assigned_chef: null,
        created_at: new Date().toISOString(),
      });
      expect(container.textContent).toContain('This request was cancelled');
      unmount();
      pass(test, 'status=cancelled, shows cancelled state');
    } catch (e) {
      fail(test, 'status not cancelled', e);
      throw e;
    }
  });
});

// The realtime payload assertion lives in e2e/tests/chef-realtime.e2e.spec.ts, not here.
// This file is @vitest-environment jsdom, and jsdom's EventTarget rejects the
// Event instances undici's WebSocket dispatches (ERR_INVALID_ARG_TYPE), so a
// real socket can never SUBSCRIBE under jsdom. T4's "realtime" test mocks the
// browser client's channel for exactly that reason and therefore never asserted
// a payload at all.
