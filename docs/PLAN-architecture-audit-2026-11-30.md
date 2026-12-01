# Architecture audit and remediation plan (2026-11-30)

Read-only audit of the whole stack against a 95-item checklist (core architecture, security, reliability and engineering practice), followed by a phased plan for everything except billing.

## Scope and evidence

- Code findings describe local `main` at `47a948a5`. The production fork may lag.
- Database findings are live production (`xouanfmyieodnqmmkuxi`), read with SELECT only.
- Live production headers could not be checked: all four hosts returned `402 DEPLOYMENT_DISABLED` (Vercel billing).
- GitHub Actions is billing-blocked: every CI and secret-scan run since 2026-11-28 fails at 0 steps. Last green CI on main: 2026-10-08.
- Billing is expected back within a few days. Until then nothing is verified by CI or deployed, so every change below is checked locally (typecheck, vitest, DB suite on the remote Docker box) and merged as a small PR. Migrations still reach the live DB immediately, so they must stay additive.

## Key findings

| # | Finding | Evidence |
|---|---|---|
| F1 | Stored XSS sink on the public homepage. Review text goes into a JSON-LD `<script>` via `JSON.stringify` with no `<` escaping. Latent: 12 unhidden reviews today, none contain `<`. | `apps/customer/app/(dashboard)/page.tsx:109,118`; `apps/customer/app/api/reviews/route.ts:12` (length cap only) |
| F2 | CSP is report-only with `'unsafe-inline' 'unsafe-eval'` in all three apps; session cookie is deliberately not HttpOnly. Nothing limits an XSS. | `tooling/security-headers.js:93`; `packages/db/src/server.ts:35` |
| F3 | Account deletion likely fails for anyone with history. `deleteUserAccount` only calls `auth.admin.deleteUser`, but `bookings.customer_id`, `bookings.provider_id`, `reviews.author_id`, `chef_bookings.customer_id` are `NO ACTION`. `wallet_ledger` cascades. | `packages/domain/src/account/services/account-service.ts:60-103`; live `pg_constraint` |
| F4 | Migration drift. 7 applied migrations have no repo file (`20261001023026`, `…029`, `…032`, `…035`, `20261001160000`, `20261001170000`, `20261001170100`). `20261007000000_bookings_list_indexes` is in the repo but not recorded as applied. | `supabase_migrations.schema_migrations` vs `supabase/migrations/` |
| F5 | Training gate can be self-certified: a module with `pass_score` but no active questions accepts the client's `score` and stores it as `source: 'quiz'`. | `apps/provider/app/api/training/[itemId]/complete/route.ts:46-68` |
| F6 | App rate limits are bypassable at GoTrue: OTP verify runs browser-to-Supabase, and OTP send and admin password sign-in can be called directly with the anon key. Hosted Auth limits unknown. | `apps/customer/app/login/login-form.tsx:136`; no `[auth.rate_limit]` in `supabase/config.toml` |
| F7 | Every active promo code is sent to every signed-in customer, via service role. | `apps/customer/app/(dashboard)/account/page.tsx:27-30` |
| F8 | Provider routes lack a role check: `/api/online`, `/api/kyc/verify`, `/api/training/*`, `/api/stripe/connect/*`. | `apps/provider/app/api/online/route.ts:30` and siblings |
| F9 | Silent failure paths: no sweeper for a `pending_match` booking that loses its offer; Deno edge functions report errors nowhere; `invoke_scheduled_edge_function` never reads the pg_net response. Cron itself is healthy (9,927 runs per job in 7 days, 0 failed). | `supabase/functions/match-cascade/index.ts:50-63`; `supabase/migrations/20261128054748_cron_bloat_cleanup_and_timeouts.sql` |
| F10 | No timeouts or retries on Resend, FCM and edge-function `fetch`; Stripe client has no explicit `timeout`/`maxNetworkRetries`. | `packages/integrations/src/resend/index.ts:35`; `firebase/messaging.ts:98`; `stripe/client.ts:20` |
| F11 | Missing Stripe idempotency keys on tip intent and the first booking intent. Edge payout transfer omits `transfer_group`, which the app path relies on. | `packages/integrations/src/stripe/client.ts:75`; `booking-service.ts:475`; `supabase/functions/payment-release/index.ts:89` |
| F12 | 48 route sites return raw DB `error.message`; 23 sites return 500 on malformed JSON. | e.g. `apps/admin/app/api/staff/route.ts:150`; `apps/customer/app/api/bookings/route.ts:71` |
| F13 | Offer creation is guarded only by a 5s Redis lock; `booking_offers` has no unique constraint. Live duplicate pending offers: 0. | `supabase/functions/match-cascade/index.ts:150-156` |
| F14 | No backup/restore runbook, no uptime alerting, one Supabase project shared by staging and production, production deploys from a fork. | `docs/` (no hits); `load/README.md:1,17` |
| F15 | Branch protection: no required checks, 0 approvals, admins exempt. Two direct pushes to main on 2026-11-28. | `gh api repos/.../branches/main/protection` |

Verified OK and not in the plan: RLS on all 60 public tables (91 policies, no anon write grants); audit log insert-only via service role; admin aal2 enforced in proxy, layout, routes and RLS; IDOR checks on every service-role site read (including `apply_provider_job_event`, which locks the booking and checks the provider); open-redirect guard; no SSRF, path traversal or command injection in runtime code; constant-time secret comparison on cron, revalidate and all three edge functions; cached counters maintained by triggers; DB `ssl=on`.

## Phase 1: security code fixes (start now, one PR each)

| # | Fix | Where | Check |
|---|---|---|---|
| 1.1 | Escape `<`, `>`, `&`, U+2028, U+2029 in every JSON-LD sink with one shared helper | `page.tsx:118` and every other `type="application/ld+json"` site | Unit test: review containing `</script>` renders inert |
| 1.2 | Training gate: reject `completed` when `pass_score` is set and no active questions exist | `training/[itemId]/complete/route.ts:46-60` | Route test |
| 1.3 | Provider role guard on `/api/online`, `/api/kyc/verify`, `/api/training/*`, `/api/stripe/connect/*` | One shared guard in `packages/db/src/route-auth.ts` | Test: customer session gets 403 |
| 1.4 | Generic client errors instead of raw DB text (48 sites); 400 on malformed JSON (23 sites) | One helper, mechanical sweep | Existing route tests |
| 1.5 | `auth/wrong-app` sign-out moves from GET to POST | customer and provider apps | Login e2e |
| 1.6 | Rate limiter on admin money routes and `csp-report` | `payments/[id]/refund`, `financials/payout`, `staff`, `csp-report` | Unit |

## Phase 2: database (additive migrations, applied live after the local DB suite passes)

| # | Fix | Note |
|---|---|---|
| 2.1 | Backfill the 7 missing migration files from `schema_migrations.statements`; record `20261007000000` as applied after confirming its indexes exist live | Do first. Every later migration depends on a replay that matches production. |
| 2.2 | Account deletion: anonymise-then-delete RPC so bookings, reviews and ledger rows survive without contact details | DB test with a user who has a completed booking. Align with the privacy policy's six-year retention claim. |
| 2.3 | Unique partial index on `booking_offers(booking_id) where status = 'pending'` | Closes F13 in the DB. Applies clean (0 duplicates today). |
| 2.4 | Size and MIME limits on the legacy `completion` bucket, or drop it if unused | Count objects first. |
| 2.5 | Drop or wire `notification_delivery_outbox` | No runtime consumer; 6 rows pending since August. |

## Phase 3: reliability

| # | Fix | Where |
|---|---|---|
| 3.1 | `AbortSignal.timeout` on Resend, FCM and edge-function fetches; explicit Stripe `timeout` and `maxNetworkRetries` | `packages/integrations`, `supabase/functions` |
| 3.2 | Idempotency keys on tip intent and the first booking intent | `stripe/client.ts:75`, `booking-service.ts:475` |
| 3.3 | Sweeper in the cascade tick: a `pending_match` booking with no pending offer gets a new offer or moves to `unmatched` | `match-cascade/index.ts` |
| 3.4 | Edge functions report failures to Sentry; alert on notifications that reach `failed` | Deno envelope POST |
| 3.5 | `transfer_group` on the edge payout transfer so both payout paths recognise each other; align its Stripe API version with the app | `payment-release/index.ts:89` |

## Phase 4: needs billing back

| # | Item |
|---|---|
| 4.1 | Enforce CSP: review report-only violations from real traffic, then switch the header key. Not safe while production is dark. |
| 4.2 | Branch protection with required checks and 1 approval; add functional e2e to `ci.yml`. |
| 4.3 | Uptime monitor on the four hosts; billing and spend alerts on Vercel and GitHub. |
| 4.4 | Backup runbook with one tested restore; confirm PITR tier. |
| 4.5 | Sync the production fork and deploy phases 1 to 3. |

## Phase 5: hygiene (any time, low risk)

- Env schema that fails fast; bring `.env.example` up to the ~107 referenced keys.
- Redact the recovery-code value in `.gitleaks-baseline.json:304`.
- README: Next 16, fork topology, how migrations actually reach the DB.
- `docs/API_MAP.md`: add the 21+ missing routes.
- Name Resend and Upstash as processors on the privacy page.

## Not planned

Circuit breakers, distributed tracing, semantic versioning, structured-logger rewrite. Absent and acceptable at current volume (67 bookings); revisit with traffic.

## Open decisions (owner)

1. **Promo codes on the account page (F7).** Intended to show every active code, or restrict to public ones? Proposal: `is_public` flag and filter.
2. **HttpOnly session cookie (F2).** Off on purpose and the browser client depends on it. Proposal: leave it, rely on 1.1 plus enforced CSP.
3. **Third admin without TOTP.** 3 `admin_user_roles` holders, 2 with a verified factor. Remove the role if the account is unused.
4. **Separate staging Supabase project (F14).** Biggest structural fix; costs money and about a day of setup. Now or after launch?
5. **Dashboard-only checks:** Supabase Auth rate limits and captcha, leaked-password protection (currently off), backup/PITR tier.
