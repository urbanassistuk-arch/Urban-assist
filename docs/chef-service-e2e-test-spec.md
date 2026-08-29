# Chef on Demand — E2E Test Spec (V1)

> Purpose: verify the full quote-based booking flow, RLS column-level security, and realtime quote updates before launch.  
> How to use: paste this entire file into Claude Code, or save as `docs/chef-service-e2e-test-spec.md` and run `Read docs/chef-service-e2e-test-spec.md and execute it.`

---

## 0. Pre-flight checks

Before any test runs, confirm:

- [ ] Supabase project is accessible (env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` loaded)
- [ ] `chef_bookings` table exists with the live schema (20260829093015 migration applied)
- [ ] No rows exist in `chef_bookings` with `status != 'requested'` from prior test runs — if any, truncate or delete them
- [ ] Admin user account exists and can log into `/admin` (note the email for tests)
- [ ] Customer test account exists (or can be created via signup flow)
- [ ] App is running locally on `http://localhost:3000` (or the agreed dev URL)

Output the current row count of `chef_bookings` and confirm the environment before proceeding.

---

## 1. Test data factory

Create a small helper module (or inline functions) to generate consistent test data:

```ts
// Example shape — adapt to your stack
function makeChefBookingOverrides(partial = {}) {
  return {
    event_type: 'Birthday dinner',
    event_date: '2026-09-15',
    guest_count: 12,
    time_slot: 'dinner',
    cuisine: ['Bengali', 'North Indian'],
    dishes_count: 6,
    venue_type: 'home_kitchen',
    helpers_count: 1,
    address: 'Flat 4B, Salt Lake, Kolkata',
    postcode: '700091',
    notes: '2 guests veg, one kid',
    cuisine_preferences: 'Less oil, no beef',
    dietary_requirements: 'Vegetarian options required',
    budget_indication: 'Mid-range',
    ...partial
  };
}
```

All tests should use this factory so failures are easy to read.

---

## 2. Customer flow tests

### T1 — Create booking request (S3 form → requested status)

**Actor:** customer (authenticated)  
**Steps:**

1. Navigate to `/services/chef-on-demand/book`
2. Fill all required fields using the factory (event date 10 days out, 12 guests, dinner slot, Bengali + North Indian, 6 dishes, home kitchen, 1 helper, valid address)
3. Submit the form
4. Capture the returned booking ID from the redirect URL `/bookings/chef/[id]`

**Verify:**

- [ ] Redirect lands on `/bookings/chef/[id]` with a valid UUID
- [ ] In Supabase (service role), query the row by ID:
  - `status = 'requested'`
  - `quoted_price_pence` is `null`
  - `chef_payout_pence` is `null`
  - All form fields match the submitted values exactly
- [ ] Page shows timeline with only "Request received" step active
- [ ] No price, no "Accept" button rendered

**Fail condition:** any field mismatch, status not `requested`, or price rendered.

---

### T2 — Status page before quote (S4 pre-quote state)

**Actor:** customer  
**Precondition:** T1 completed, booking ID known

**Steps:**

1. Hard-refresh `/bookings/chef/[id]` (bypass cache)
2. Inspect the DOM for any currency symbols or numeric price values

**Verify:**

- [ ] Timeline shows exactly one active step: "Request received"
- [ ] No element contains `₹` or ` £` or any 4–5 digit number that could be a price
- [ ] No "Accept" / "Confirm" button present (or if present, disabled with tooltip "Waiting for quote")

**Fail condition:** any price-like value visible, or actionable accept button.

---

### T3 — Admin creates quote (S6 quote builder)

**Actor:** admin (service role or admin UI)  
**Precondition:** T1 booking exists with `status = 'requested'`

**Steps:**

1. Admin logs into `/admin/chef-requests`
2. Opens the booking from T1 (top of "New" tab)
3. Clicks "📞 Call" (simulate call — no actual call needed)
4. Enters:
   - `quoted_price_pence = 450000` (i.e. £4,500 or ₹4,500 — match your currency convention)
   - `quote_summary = "Chef + 1 helper · 6 dishes · ~4 hrs · incl. cleanup"`
   - `chef_payout_pence = 320000`
   - `assigned_chef = "Chef Rahul"`
   - `admin_notes = "Customer confirmed menu over call, prefers less oil"`
5. Clicks "Send Quote"

**Verify (DB, service role):**

- [ ] `status` updated to `'quoted'`
- [ ] `quoted_price_pence = 450000`
- [ ] `quote_summary` matches exactly
- [ ] `chef_payout_pence = 320000`
- [ ] `assigned_chef = "Chef Rahul"`
- [ ] `admin_notes` populated
- [ ] `updated_at` advanced

**Fail condition:** status not `quoted`, any field mismatch, or `updated_at` unchanged.

---

### T4 — Customer sees quote in realtime (S4 quote card)

**Actor:** customer  
**Precondition:** T3 completed, customer has `/bookings/chef/[id]` open in a separate browser/tab

**Steps:**

1. With the status page already open (from T2), wait for the admin's update to propagate (or manually refresh if realtime is flaky in test env)
2. Inspect the rendered quote card

**Verify:**

- [ ] Quote card appears with gold styling (`#C9A227` borders/background)
- [ ] Displays the exact amount: ` £4,500` (or `₹4,500` — match your currency)
- [ ] `quote_summary` text rendered verbatim
- [ ] "Accept & Confirm" button enabled
- [ ] "Discuss Again" button present
- [ ] "📞 Call booking manager" button present

**Fail condition:** quote not visible, amount wrong, summary truncated, or buttons missing.

---

### T5 — Customer accepts quote (quoted → confirmed)

**Actor:** customer  
**Precondition:** T4 quote visible

**Steps:**

1. Click "Accept & Confirm"
2. Wait for navigation/toast
3. Refresh the page

**Verify (DB, service role):**

- [ ] `status = 'confirmed'`
- [ ] `quoted_price_pence` unchanged (still 450000)
- [ ] `updated_at` advanced
- [ ] Page shows timeline with "Confirmed" step active
- [ ] No payout/admin notes visible anywhere in the DOM

**Idempotency check:**

4. Click "Accept & Confirm" again (or call the API endpoint directly a second time with same payload)

**Verify:**

- [ ] Second call does not create a duplicate row or error with 500
- [ ] Response indicates "already confirmed" or similar graceful handling
- [ ] Status remains `confirmed`

**Fail condition:** status not `confirmed`, payout visible, or hard error on double-accept.

---

### T6 — Admin marks completed (confirmed → completed)

**Actor:** admin  
**Precondition:** T5 booking confirmed

**Steps:**

1. Admin opens `/admin/chef-requests/[id]`
2. Changes status to "Completed" (or clicks "Mark COMPLETED")
3. Saves

**Verify (DB, service role):**

- [ ] `status = 'completed'`
- [ ] `quoted_price_pence` and `chef_payout_pence` unchanged
- [ ] Customer status page shows "Completed" step active
- [ ] Customer still cannot see `chef_payout_pence` or `admin_notes` (spot-check DOM and/or run a select as authenticated role)

**Fail condition:** status not `completed`, or customer can see payout/admin-only fields.

---

## 3. RLS column-level security tests

These must run as SQL in the Supabase SQL editor or via a script using the `authenticated` role (not service role).

### T7 — Authenticated user cannot read payout/admin columns

**Actor:** authenticated customer (non-admin)  
**Precondition:** any `chef_bookings` row exists (use T1 booking)

**Steps:**

1. As `authenticated` role, run:
   ```sql
   select id, quoted_price_pence, chef_payout_pence, admin_notes
   from chef_bookings
   where id = '<booking-id-from-T1>';
   ```

**Verify:**

- [ ] Query fails with `permission denied` (or returns no rows if your policy is row-level hide)
- [ ] No error about missing columns (proves columns exist but are blocked)

**Then verify readable columns work:**

2. Run:
   ```sql
   select id, event_type, event_date, guest_count, status, quote_summary
   from chef_bookings
   where id = '<booking-id-from-T1>';
   ```

**Verify:**

- [ ] Query succeeds and returns the row

**Fail condition:** payout/admin columns readable, or readable columns blocked.

---

### T8 — Authenticated user cannot write quoted_price_pence

**Actor:** authenticated customer  
**Precondition:** T1 booking with `status = 'requested'`

**Steps:**

1. As `authenticated` role, attempt:
   ```sql
   update chef_bookings
   set quoted_price_pence = 99900
   where id = '<booking-id-from-T1>';
   ```

**Verify:**

- [ ] Update fails with `permission denied` or affects 0 rows
- [ ] `quoted_price_pence` remains `null` (or original value)

**Fail condition:** update succeeds and changes the value.

---

### T9 — Service role can read/write all columns

**Actor:** service role  
**Precondition:** same booking

**Steps:**

1. As `service_role`, run:
   ```sql
   select id, quoted_price_pence, chef_payout_pence, admin_notes
   from chef_bookings
   where id = '<booking-id-from-T1>';
   ```
2. Then:
   ```sql
   update chef_bookings
   set admin_notes = 'RLS test note'
   where id = '<booking-id-from-T1>';
   ```

**Verify:**

- [ ] Select returns all columns with values
- [ ] Update affects 1 row
- [ ] `admin_notes` now equals `'RLS test note'`

**Fail condition:** any column blocked for service role.

---

## 4. Edge cases

### T10 — Constraint: confirmed requires quoted price

**Actor:** service role (direct DB manipulation)  
**Precondition:** booking with `status = 'requested'`, `quoted_price_pence = null`

**Steps:**

1. Attempt:
   ```sql
   update chef_bookings
   set status = 'confirmed'
   where id = '<booking-id>' and quoted_price_pence is null;
   ```

**Verify:**

- [ ] Update fails with check constraint violation (or affects 0 rows if your DB enforces it)
- [ ] Status remains `requested`

**Fail condition:** status changes to `confirmed` with null price.

---

### T11 — Discuss Again flow (quoted → requested or new note)

**Actor:** customer then admin  
**Precondition:** T4 quote visible (`status = 'quoted'`)

**Steps:**

1. Customer clicks "Discuss Again"
2. Verify status either:
   - Reverts to `requested`, OR
   - Stays `quoted` but adds a flag/note that admin sees
3. Admin opens the booking, sees the "Discuss Again" signal, adjusts quote (e.g. changes price to 420000), re-sends

**Verify:**

- [ ] Customer sees updated quote with new amount
- [ ] No duplicate rows created

**Fail condition:** duplicate bookings, or quote not updateable after "Discuss Again".

---

### T12 — Cancel from requested state

**Actor:** customer  
**Precondition:** T1 booking with `status = 'requested'`

**Steps:**

1. Customer opens `/bookings/chef/[id]`
2. Clicks "Cancel request" (if present) or calls cancel API
3. Confirm cancellation

**Verify (DB):**

- [ ] `status = 'cancelled'`
- [ ] Admin queue no longer shows it in "New" tab (or shows under "Cancelled" with grey pill)

**Fail condition:** status not `cancelled`, or still appears as actionable in admin queue.

---

## 5. Reporting format

For each test (T1–T12), output exactly:

```
T1 — Create booking request
Status: PASS / FAIL
Notes: <one-liner, e.g. "All fields matched, status=requested, no price rendered">
DB snapshot (service role): { id, status, quoted_price_pence, chef_payout_pence }
```

At the end, produce a summary table:

| Test | Status | Notes |
|------|--------|-------|
| T1   | PASS   | ...   |
| T2   | ...    | ...   |

If any test fails, stop and show the exact error message + the step where it failed. Do not proceed to the next test until I say "continue".

---

## 6. Execution order

Run tests in this exact sequence:

1. T1 → T2 → T3 → T4 → T5 → T6 (happy path, one booking)
2. T7 → T8 → T9 (RLS suite)
3. T10 → T11 → T12 (edge cases)

Between T1–T6, reuse the same booking ID so you're testing state transitions on one row. For RLS tests, you can create a fresh booking if needed.

---

## 7. Cleanup

After all tests pass:

- [ ] Delete all test rows from `chef_bookings` (or truncate if allowed)
- [ ] Confirm row count is back to 0 (or baseline)
- [ ] Commit any test helper code you created under `apps/customer/__tests__/chef-e2e.ts` or equivalent

---

## 8. Handoff to OpenCode

Once this spec is validated manually (or via a headless browser script), the same flow can be automated in Playwright/Cypress. For now, treat this as the canonical checklist for manual + semi-automated E2E.