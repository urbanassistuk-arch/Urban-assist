# Plan: test strategy across customer, provider and admin

Handoff document. Six phases, **one Codex invocation per phase**, one commit each.
Phases 0–3 are independent of each other after 0. Phase 5 is blocked (see below).

Branch off `feat/mobile-conformance-service-first-browse`, or `main` once merged.

---

## The baseline — read this before writing a single test

This repo is **not** short of tests. It has **52 test files / 300 passing / 29 skipped**:

| Location | Files | Character |
| --- | --- | --- |
| `apps/admin/lib` | 15 | pure filter/parser/metric functions |
| `apps/customer/lib` | 14 | helpers + jsdom component tests |
| `packages/domain/src` | 10 | pricing, matching score, job-status machine, training |
| `packages/db/src` | 5 | **real Postgres** (`*.db.test.ts`), skipped without a local stack |
| `apps/provider/lib` | 4 | commission maths, register guard, chat pane |
| `packages/utils/src` | 4 | format, client-ip, sentry scrubbing |

Read `apps/provider/lib/provider-data.test.ts` before writing anything. It is the
standard: it asserts the commission base is `price_pence` **not** `total_pence`,
proves `commission + net === gross` across a 6×6 matrix, and checks
`loadCommissionTable` **throws** rather than defaulting to 0%. Match that bar.

**Do not re-test what is already covered.** `pricing-service`, `matching-engine`
scoring, `job-status` transitions, `assignment-engine` scoring, `admin-policy`
role matrix, `quiz` scoring, `format` — all have real suites.

## Ground rules

- **Never point a test at the remote project.** `apps/customer/.env` holds the
  production Supabase host. DB tests must run against `supabase start`
  (`127.0.0.1:54321`) only. See Phase 0a — this is currently unguarded.
- **Never fabricate trust data.** No seeding fake providers, ratings or reviews
  in any shared database to make a test pass. Build fixtures in the local stack,
  or test the pure function.
- Do not weaken a test to make it green. If behaviour looks wrong, it may be —
  see the Findings appendix; several items need a product decision **before**
  a test freezes them.
- `next build` needs **Node 22** (system Node 25 crashes it) plus
  `NODE_OPTIONS=--max-old-space-size=6144`.
- Gates after each phase: `pnpm -r typecheck && pnpm test && pnpm design:lint`.

---

## Phase 0 — Wiring and safety (do this first; everything else depends on it)

### 0a. Stop DB tests from being able to hit production

`packages/db/src/rls.db.test.ts:9-20` resolves its target via `envLocal()`:
`process.env` first, then `apps/customer/.env.local`, else `127.0.0.1:54321`.
That file does not exist today, so the suites skip — currently safe. But
`apps/customer/.env` points at the live project, and the moment anyone creates a
`.env.local` with remote credentials (an ordinary dev habit), these suites begin
**inserting rows, claiming offers and probing RLS against production**.

Add a shared guard used by all five `*.db.test.ts` files: resolve the URL, and if
its host is not `localhost`/`127.0.0.1`, **fail loudly** — not skip. A skip here
reads as a pass, which the repo's own CI comment already warns about.

### 0b. Make API tests collectable

`vitest.config.mts` includes only `packages/**/*.test.ts` and
`apps/**/lib/*.test.ts(x)`. All **72 API routes** live under `app/api/**`, which
neither glob reaches — a test written beside a route silently never runs.

Extend `include` to cover API route tests. Keep the existing convention working.
Prove the wiring in the same commit with **one** test that fails if collection is
broken (see 0c).

### 0c. First API test — `POST /api/auth/start` (customer)

Chosen because it has a genuinely pure prefix: referral parse, missing `value`,
`mode !== 'phone'`, and the UK/IN phone gate all return **before** any Redis or
`createServiceRole()` call (`apps/customer/app/api/auth/start/route.ts:48-71`).
No DB, no network.

Assert: 400 on bad referral; 400 `Missing value`; 400 for `mode:'email'`; 400
with the UK/IN message for a malformed number; and that a **valid** number gets
past the gate (mock the service-role client). Pattern to copy:
`apps/provider/lib/provider-register-guard.test.ts` — it imports the real `POST`
and mocks `@urban-assist/db/server`.

### 0d. Housekeeping

`apps/admin/package.json` has **no `test` script** (customer and provider do).
Add coverage reporting via `@vitest/coverage-v8` — **report only, no thresholds**.
Thresholds on a codebase this shape produce noise; the number is for reading.

---

## Phase 1 — API route auth boundaries (72 routes)

The highest value per line in the whole plan. Middleware **excludes `/api`** in
all three apps (`apps/*/middleware.ts` matcher), so every route re-implements its
own auth. That is 72 independent chances to get it wrong, and exactly one route
currently has a test.

For each route assert the boundary only — not the happy path:

1. **401** with no session.
2. **403** for the wrong role (customer session on a provider route, etc.).
3. **403** for an authenticated admin lacking the specific permission.
4. **Zero writes on rejection** — `provider-register-guard.test.ts` already
   asserts this and it is the assertion that matters most.

Priority order, by blast radius:

| Priority | Routes |
| --- | --- |
| P0 | `admin/api/financials/payout` (batch), `admin/api/tickets/[id]/actions` (refund/credit), `provider/api/stripe/payout`, `admin/api/staff` |
| P0 | `admin/api/bookings/[id]/assign`, `admin/api/kyc/[id]` POST, `admin/api/providers/[id]` PATCH |
| P1 | `provider/api/offers/[id]` PATCH, `provider/api/jobs/[id]/status`, `provider/api/jobs/[id]/complete`, `provider/api/cash-confirm` |
| P1 | `customer/api/bookings`, `customer/api/bookings/[id]/{pay,cancel,reschedule}` |
| P2 | everything else, including the deliberately-public ones (`csp-report`, `monitoring`) — assert they *stay* public and rate-limited |

**Note for admin routes:** `requireAdminPermission` returns a **service-role**
client (`apps/admin/lib/admin-auth.ts:23`), so RLS is bypassed on that path. The
route guard is the only control. Test it as such.

---

## Phase 2 — The money path has no tests at all

`packages/integrations/src/stripe/payouts.ts` is **entirely uncovered**:
`releaseProviderEarnings` (`:100-203`), `assertConnectPayoutReady` (`:82-90`),
`createPayoutOnboardingLink` (`:28-79`). So are the SQL functions
`claim_booking_payout`, `set_booking_payout_hold` and `commission_bps`.

This is the code that moves real money.

Unit tests (mock the Stripe client and the DB client):

- `assertConnectPayoutReady` rejects unless **both** `details_submitted` and
  `payouts_enabled`.
- `releaseProviderEarnings` classifies each booking into
  `{released, processing, alreadyPaid, failed, held}` correctly.
- The Stripe **idempotency key** is exactly `urban-assist:booking:${id}:payout:v1`
  (`payouts.ts:161`) — a changed key means double payment.
- `payout_on_hold` is detected and counted as `held`, not `failed`
  (`payouts.ts:138` matches on a substring — assert the current contract, and see
  Finding 7).
- **The dangerous branch:** transfer succeeds, the follow-up `payouts` update
  fails → the row is marked `failed` **after the money moved** (`:163-174`).
  Write the test that documents this, and read Finding 4 first.

DB tests (`*.db.test.ts`, local stack only): `claim_booking_payout` pays
`price_pence − round(price_pence × commission_bps / 10000)`, **card only** (cash
excluded — it was previously double-paying), and the lease/CAS prevents a second
claim.

---

## Phase 3 — Invariants that catch drift

Cheap tests that fail when two copies of the same rule diverge.

1. **Permission model exists in three places** — `apps/admin/lib/admin-policy.ts`
   (`ROLES_BY_PERMISSION`), `packages/domain/src/admin/services/admin-service.ts:17-33`
   (a duplicate literal), and SQL `admin_has_permission`
   (`202608170005_admin_has_permission_from_roles.sql`, whose header says it
   "must stay in step"). `admin-policy.test.ts` locks **one** of the three.
   Add a test asserting the TS copies are identical, and a `.db.test.ts` asserting
   the SQL function agrees for every (role, permission) pair. Note the namespaces
   differ — TS `can_manage_*`, SQL `manage_*` — so the test must encode the mapping.
2. **`OFFER_TTL`** — `packages/utils/src/constants.ts:4` is **600**;
   `supabase/functions/match-cascade/index.ts:21` is **90**. See Finding 1; decide
   first, then assert one value.
3. **Commission base agreement** — `provider-data.test.ts` already proves the JS
   side. Add the `.db.test.ts` half so JS and SQL cannot drift.
4. **Job status machine vs the completion route** — `job-status.ts` owns the
   transitions, but `api/jobs/[id]/complete/route.ts:376-391` does its own CAS
   and bypasses `updateJobStatus`. Assert both agree that only `in_progress →
   completed` is legal.

---

## Phase 4 — End-to-end (Playwright)

Nothing exists today. Install Playwright, run against a local production build
plus `supabase start`. Three specs, one per app — the flows already walked
manually many times:

**Customer:** home → category → subcategory → add to cart → OTP login
(`919876543210` / `123456`) → 3-step wizard → cash booking → bookings list shows
it. **Trap: `/` renders the mobile tree only under a mobile user agent** —
`isMobileUA()` is read server-side at `app/(dashboard)/page.tsx:59`. A 390px
viewport without an iPhone UA renders the desktop tree and verifies nothing.

**Provider:** login → go online → receive the offer → accept → status ladder
(`on_the_way → arrived → in_progress` with the 4-digit start code) → complete
with a photo. This is the app's least-covered lifecycle.

**Admin:** login **including TOTP** → assign a booking → verify the audit row
lands in `audit.admin_action_logs`.

Seed fixtures into the **local** stack only. Do not reuse the demo phone numbers
against anything but local.

---

## Phase 5 — Load testing (BLOCKED — do not start)

You chose a **staging Supabase project**. It does not exist yet. This phase
cannot begin until:

1. A staging Supabase project is provisioned — **separate from
   `xouanfmyieodnqmmkuxi`**, which is production.
2. Its URL and keys are supplied as CI secrets / env vars.
3. Stripe is confirmed to be in **test** mode for that environment.

Hard rule: **the load target host must be asserted at startup and must never be
the production host.** Same failure mode as Phase 0a, with more traffic.

When unblocked: k6 or autocannon (no heavy deps), scenarios over `/browse`,
`/services/[category]`, `POST /api/quote`, and the booking creation path. Record
a baseline the way `docs/perf/baseline-2026-08-23/` records Lighthouse numbers —
literal figures, no invented targets.

---

## Findings — real defects the census turned up

These are **not** test gaps. Several need a decision before a test encodes them.
Do not silently "fix" any of them inside a testing commit.

**Provider / money**

1. **`OFFER_TTL` has two values** — 600s (`packages/utils/src/constants.ts:4`) vs
   90s (`supabase/functions/match-cascade/index.ts:21`). Both write `responds_by`.
   The UI ring computes against 600 (`offer-card.tsx:70`), so a cron-created offer
   starts at ~15% and dies 6.6× sooner than shown.
2. **Earnings balance ≠ what will be paid** — `api/earnings/balance/route.ts:40-53`
   counts completed card bookings and subtracts only `paid` payouts;
   `202608030011_payouts_card_only_net.sql` requires `payments.status='succeeded'`
   and ignores in-flight releases. Balance can overstate.
3. **Gross and net on one screen** — `earnings/page.tsx:91-103` lists transactions
   at `price_pence` (gross) under a commission-net balance.
4. **`POST /api/stripe/payout` is session-only** — no rate limit, no confirmation;
   releases *all* eligible bookings. Transfer-succeeds-then-update-fails marks the
   row `failed` after the money moved (`payouts.ts:163-174`).
5. **Acceptance rate is damaged by the system** — `recompute_acceptance` filters on
   `decline_reason`, but the neutrality marker is `resolved_by_system`. A bare
   `expired` counts against the provider, and it is 20% of the matching score.
6. **Offer expiry partly depends on the provider's own browser** —
   `offer-card.tsx:58-67` fires the expire call from a `setInterval`; an offer
   opened after its deadline stays actionable (`:52`).
7. **`payout_on_hold` detected by `String.includes`** (`payouts.ts:138`) — a
   message change silently reclassifies a hold as a failure.

**Admin**

8. **Wallet credit is capped in one path and unbounded in the other** — £500 in
   `api/tickets/[id]/actions/route.ts:23`; `app/(app)/customers/[customerId]/page.tsx:37`
   validates only `pounds > 0`.
9. **Ticket close writes no audit row** — `admin-service.ts:184-187` updates status
   with no `append_admin_action_log`. Invisible in `/audit`.
10. **The staff workload metric reads the wrong table** — `api/staff/route.ts:118`
    counts `public.audit_log` by `actor_id`, but admin actions land in
    `audit.admin_action_logs` as `actor_user_id`. Reads near-zero.
11. **No audit on logout, failed login, or TOTP enrollment** — `ADMIN_LOGIN` is
    written only on successful `mfa/verify`.
12. **`can_view_audit_log` is not a permission** — `admin-policy.ts:50` returns true
    for every role, and the guard hands back a service-role client.
13. **`ml_recommendation` is a reachable stub that throws** — selectable via query
    param and POST body (`assignment-engine.ts:106-115`).
14. **Auth failures are string-matched** — a Supabase error whose message contains
    `forbidden` maps to 403 across the admin routes.
15. **Two independent scoring functions** — `apps/admin/lib/assignment-engine.ts`
    and `packages/domain/src/matching`, different weights, no shared test, and
    admin imports nothing from matching.

---

## Out of scope

- Fixing any Finding above.
- Visual regression, accessibility automation, mutation testing.
- Coverage thresholds (report only, per 0d).
- The `service-image.tsx` stripe-placeholder drift (tracked separately).
