# End-to-end suites (Playwright)

Three specs, one per app, walking the flows that are exercised manually on every
release but were never automated:

| Spec | Flow |
|---|---|
| `tests/customer.e2e.spec.ts` | OTP login → mobile home tree → category → subcategory → 3-step wizard → **cash** booking → bookings list |
| `tests/provider.e2e.spec.ts` | login → go online → receive offer → accept → `on_the_way → arrived → in_progress` (4-digit start code) → complete with photo |
| `tests/admin.e2e.spec.ts` | login incl. **TOTP enrollment** → assign an unassigned booking → audit row lands in `audit.admin_action_logs` and renders on `/audit` |
| `tests/chef-quote-form.e2e.spec.ts` | admin TOTP login → chef request: **Enter in the price field saves, never quotes** (hidden default Save), hidden Save out of the Tab order, Send Quote carries its own intent → customer OTP login → stale accept after a requote **409s**, fresh accept pins the new price |
| `tests/security.e2e.spec.ts` | **attack harness**: aal1 session vs admin API, cross-user pay/view, forged PostgREST insert, cross-provider complete, unauthenticated sweep, TOTP brute force, wrong-MIME upload |

## Prerequisites

1. **Local stack**: `supabase start`, then migrations + seed
   (`supabase db reset` is the reliable path). Nothing in these suites may run
   against the remote project — `support/env.ts` resolves Supabase through the
   same local-only guard as the vitest DB suites.
2. **Production builds** (Node 22 — system Node ≥24 crashes `next build`):
   ```bash
   NODE_OPTIONS=--max-old-space-size=6144 pnpm -r build
   ```
3. **Browser**: `pnpm exec playwright install chromium` (first run only).

## Run

```bash
pnpm e2e            # boots next start for :3000/:3001/:3002 itself
pnpm e2e:headed     # watch it happen
pnpm attack         # security probes only (tests/security.e2e.spec.ts)
```

Point `CUSTOMER_URL` / `PROVIDER_URL` / `ADMIN_URL` at a preview deployment
to attack it instead of the local stack; the Supabase-backed probes (forged
insert, wrong-MIME upload) skip without local keys.

Servers you already started manually are reused. The admin account is created
idempotently by `global-setup.ts` (`e2e-admin@urban-assist.test`, local stack
only) with a fresh TOTP enrollment every run; override via `E2E_ADMIN_*` env
vars.

## Fixtures

`support/fixtures.ts` creates a `pending_match` booking + pending offer for the
seeded provider/customer (local UUIDs from `supabase/seed.sql`) and deletes
them again after each spec. The start code for the provider ladder is read
straight out of `booking_start_codes` — the customer-facing surface of the same
row.

## Known limits

- Specs assert user-visible outcomes, not pixel layout; selectors are role/text
  based so copy tweaks degrade into visible failures rather than silent skips.
- The customer suite runs under an iPhone user agent on purpose: the home tree
  is chosen server-side by `isMobileUA()`, so a bare 390px viewport would walk
  the desktop tree and verify nothing.
- Without Stripe test keys (`STRIPE_SECRET_KEY` + `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`),
  expect 2 skips (card-step C1, mobile + desktop) — a visible skip, never a
  false green. With both keys set, expect 0 skips. Half-config (exactly one
  key) is a hard error: the Pay-now radio never renders without a skip.
- Payment Element rollout (`NEXT_PUBLIC_PAYMENT_ELEMENT=1`, baked at build time):
  the legacy card-step C1 skips and the payment-element C1 runs instead (same OTP
  budget — no net new sends). To exercise the new UI: `NEXT_PUBLIC_PAYMENT_ELEMENT=1`
  must be set for BOTH the production build and the Playwright run. Default builds
  (flag unset) keep asserting the Card Element fallback.
- Never run the customer and provider quality suites in parallel: they share
  one OTP budget (5 sends / 15min per seeded phone). The provider suite caches
  its login in `e2e/.auth/provider.json` for 10 minutes to stay under the cap.
- The Playwright browser image must match the `@playwright/test` version in
  `pnpm-lock.yaml` (currently derived to `mcr.microsoft.com/playwright:v1.63.0-noble`).
  `scripts/local-ci-docker.ps1` derives and asserts this; a stale image cannot
  launch the repo's browsers and every browser test dies at launch.
