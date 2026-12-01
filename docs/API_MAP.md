# API Map — Urban Assist

Every HTTP route in the monorepo (Next.js App Router `route.ts` handlers), grouped by app.
All routes are Next.js Route Handlers under `/api`. Auth = Supabase session cookie unless noted.

Shared packages used throughout:

- `@urban-assist/db/server` — `getSupabaseServer()` (session client) / `createServiceRole()` (admin client)
- `@urban-assist/domain` — business logic (bookings, payments, matching, reviews, etc.)
- `@urban-assist/integrations` — Stripe, Redis/Upstash rate limits, Firebase, Resend, postcode lookup
- `@urban-assist/utils` — runtime env validation (`validateRuntimeEnv`), phone normalisation, IP extraction, rate-limit keys

---

## 1. Customer app (`apps/customer`)

### Auth

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/start` | POST | Starts phone OTP login/signup. UK (+44) and India (+91) mobiles only. Rate-limited per IP (30/15min, only if trusted IP) **and** per phone number (5/15min). Looks up existing role via `role_for_phone` RPC — returns 403 `wrong_app` if the number belongs to a non-customer account. Passes referral code into signup metadata. |
| `/api/auth/wrong-app` | POST | Signs out the session and redirects (303) to `/login?error=wrong_app`, preserving any safe internal `redirect` param. POST-only so cross-site `<img src>` / prefetch cannot sign out a session. |

### Bookings & payments

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/bookings` | POST | Creates a booking via domain `createBooking` (price calc, promo code, wallet application, preferred provider, deterministic `idempotencyKey` on initial card PaymentIntent). Requires either `provider_service_id` or `service_sku_id`. Rate-limited per user (`bookingCreateRateLimit`). Payment method: `card` \| `cash`. |
| `/api/bookings/[id]/pay` | POST | Recovers an interrupted card payment: re-uses a still-confirmable Stripe PaymentIntent, heals a succeeded-but-unrecorded payment row (missed webhook), or issues a fresh intent. Returns `client_secret`. Answers `{ status: 'processing' }` (no secret) while an async rail is in flight so the client stands down instead of double-confirming. Card bookings only; rejects cancelled bookings; 503 when Stripe unconfigured. |
| `/api/bookings/[id]/cancel` | POST | Cancels own booking via domain `cancelBooking` with optional reason (max 200 chars). 403 forbidden / 404 not found / 400 otherwise. |
| `/api/bookings/[id]/reschedule` | POST | Reschedules own booking to a new ISO datetime via domain `rescheduleBooking`. |
| `/api/bookings/[id]/retry` | POST | Re-runs dispatch/matching for an unmatched booking via domain `retryMatching`. |
| `/api/tips` | POST | Creates a Stripe Connect tip PaymentIntent routed to the assigned provider's connected account (min £1), keyed by validated `Idempotency-Key` header (namespaced by booking + user) or deterministic default key. Verifies booking ownership + provider payout setup; rate-limited per user. Returns `clientSecret` + `paymentIntentId`. |
| `/api/stripe/webhook` | POST | **Unauthenticated** Stripe webhook (signature-verified). Settles card payments. Handles: `payment_intent.succeeded` (marks payment succeeded from `pending`/`authorized`/`failed`; tips tracked separately), `payment_intent.payment_failed`, `payment_intent.processing`, `charge.refunded` (full refund → `refunded`; partial → payout hold), `charge.dispute.created` (payout hold), `charge.dispute.closed` (release hold only if won/warning_closed). Idempotent via `stripe_webhook_events` claim table with 5-min stale-claim takeover; writes `audit_log` rows for money events. |
| `/api/quote` | POST | Display-only price quote using the exact same `computeNetServicePrice` math as booking creation, so the "Pay £X" button matches the Stripe intent. Returns `base_pence` + `net_pence`. |

### Chef on Demand, Social & Moderation

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/chef-bookings` | POST | Submits a bespoke Chef on Demand request (`status='requested'`, lead capture without upfront payment); rate-limited (`chefBookingRateLimit`); asynchronously runs `runChefTriage` via `after()` when Art. 9 DPA gating allows. |
| `/api/chef-bookings/[id]/respond` | POST | Customer response to a quoted chef booking (`accept` → `confirmed` with optional optimistic `quoted_price_pence` check, `discuss` appends to notes, `cancel` → `cancelled`). |
| `/api/chef-bookings/[id]/review` | POST | Rates a completed chef booking (1–5 + optional comment) into `chef_reviews` via service role after explicit `customer_id` ownership check; 404 not-own, 409 `not_completed` / `already_reviewed`. Rate-limited `rl:write:reviews`. |
| `/api/reviews` | POST | Submits a 1–5 star review + optional comment on a completed booking via domain `submitReview`; 409 on duplicate. |
| `/api/messages` | POST | Sends an in-booking chat message (≤2000 chars) via domain `sendBookingMessage`; participation checked server-side. |
| `/api/report` | POST | Reports a review, message, or profile (`user_reports`, rate-limited `writeRateLimit('report')`); deduplicates one open report per reporter/target (409). |
| `/api/support` | POST | Opens a support ticket (category, description ≥10 chars, optional booking ref + evidence URL). Booking ownership verified. |
| `/api/referrals/code` | POST | Get-or-create the caller's referral code (creation needs service role because RLS is SELECT-only on referrals). |

### Account

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/account/export` | POST | GDPR data export — downloads all user data as JSON attachment via domain `exportUserData`. |
| `/api/account/delete` | POST | GDPR account deletion via domain `deleteUserAccount`; 409 with reason if blocked (e.g. open jobs). |
| `/api/account/email` | POST | Updates `profiles.email` (service-role write; column excluded from client UPDATE grants). |

### Device, Voice & Infra

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/fcm-token` | POST | Registers an FCM push token (+optional device label) for the signed-in user. |
| `/api/firebase/token` | POST | Mints a Firebase custom token for the Supabase user (Realtime DB auth). 503 if Firebase fails. |
| `/api/postcode/[code]` | GET | Postcode lookup (lat/lng via integrations/postcode with 5s timeout); 404 on invalid postcode. |
| `/api/platform-status` | GET | **Unauthenticated** maintenance/min-build banner state (`appStatusFor('customer')`, 30s CDN/edge cached). |
| `/api/revalidate` | POST | **Secret-auth** (`Authorization: Bearer REVALIDATE_SECRET`, 503 unset / 401 mismatch). Flushes whitelisted Next cache tags (`catalog-tree`, `homepage-data`, `chef-social-proof`, `platform-settings`). |
| `/api/voice/inbound` | POST | **Twilio-signature-verified** (`X-Twilio-Signature`) masked call bridge webhook returning TwiML `<Dial>` or `<Say>` for active bookings. 503 when `TWILIO_AUTH_TOKEN` or `CALL_BRIDGE_NUMBER` is unset; 403 on bad signature. |
| `/api/monitoring` | POST | Hand-written **Sentry tunnel** (unauthenticated). Pins relay to configured DSN only, rate-limits via Upstash (fails closed 503 without it), caps body at ~1MB, forwards envelopes to Sentry. |
| `/api/csp-report` | POST | **Unauthenticated** CSP violation report collector. Rate-limited per IP (`rl:csp:report`), caps body at 8KB, logs sanitised entries, always returns 204 (or 429 on limit). |

---

## 2. Provider app (`apps/provider`)

### Auth & registration

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/start` | POST | Phone OTP for providers (UK + India mobiles). Per-phone rate limit. Pre-OTP role gate via `role_for_phone` RPC → 403 `wrong_app` for customer numbers. Signup metadata carries `role: 'provider'`. |
| `/api/auth/wrong-app` | POST | Signs out the session and redirects (303) to provider `/login?error=wrong_app`, preserving safe internal `redirect`. |
| `/api/register` | POST | Completes sole-trader onboarding after OTP: personal details, NINO/UTR, postcode geocode, travel radius, bank sort code + account number. Hard role gate (`role='provider'`). Sets `registration_completed=true`. |

### Job lifecycle

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/offers/[id]` | PATCH | Accept/decline a dispatched job offer via domain `respondToOffer` (rate-limited per user). 409 on schedule conflict. |
| `/api/offers/[id]/expire` | POST | Expires a stale offer so dispatch cascades onward. Ownership-checked. |
| `/api/jobs/[id]/status` | PATCH | Moves a job through `on_the_way → arrived → in_progress`. `in_progress` requires the 4-digit customer start code verified by `verify_booking_start_code` RPC. |
| `/api/jobs/[id]/complete` | POST | Completes a job from `in_progress`: multipart form with required notes + optional completion photo uploaded to `completion-photos` bucket; appends Firebase status event and notifies customer. |
| `/api/jobs/[id]/photo` | POST | Decoupled idempotent completion proof-of-work photo upload (`client_event_id`-keyed) for offline outbox replay after job completion. |
| `/api/cash-confirm` | POST | Assigned provider confirms cash collection once a job is `in_progress` or `completed` via domain `confirmCashPayment`. |
| `/api/online` | POST | Toggles provider availability (`is_online` + `last_seen_at`, service-role write). |
| `/api/location` | POST | Enforces `provider` role; upserts live GPS position into `provider_location` and mirrors to Redis cache (`provider:loc:{id}`). |

### Earnings & payouts

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/earnings/balance` | GET | Commission-net releasable balance mirroring `claim_booking_payout` eligibility (completed bookings with succeeded card payments, excluding holds/active leases). |
| `/api/stripe/payout` | POST | Self-service payout request via `releaseProviderEarnings` (`transfer_group: booking:{id}`, server-derived amount). |
| `/api/stripe/connect/onboard` | POST | Creates a Stripe Express onboarding link (`/earnings`); writes `profiles.stripe_account_id` with service role. |
| `/api/stripe/connect/dashboard` | POST | Creates a Stripe Express dashboard login link for the provider's connected account. |

### KYC & training

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/kyc/verify` | POST | Submits documents for review (`kyc_status='pending'` + background-check consent) via `submitProviderDocumentsForReview`. |
| `/api/training/[itemId]/quiz` | GET | Returns quiz questions for an active training item (without `correct_index`) + pass score. |
| `/api/training/[itemId]/quiz` | POST | Scores answers server-side (`scoreQuizAttempt`), records attempt, upserts completion and refreshes training eligibility snapshot. |
| `/api/training/[itemId]/complete` | POST | Marks non-quiz training item done/undone; quiz items must pass `/quiz`. |

### Device, health & shared routes

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/fcm-token` | POST / DELETE | Registers (`POST`) or removes (`DELETE`, single token or all user tokens) FCM push device registrations. |
| `/api/health` | GET | **Unauthenticated** zero-DB liveness probe (`{ status: 'ok' }`, `no-store`) for offline/connectivity checks. |
| `/api/platform-status` | GET | **Unauthenticated** maintenance/min-build banner state (`appStatusFor('provider')`, 30s cached). |

Shared twins with customer routes: `/api/messages` · `/api/reviews` · `/api/support` · `/api/firebase/token` · `/api/account/export` · `/api/account/delete` · `/api/monitoring` · `/api/csp-report`.

---

## 3. Admin app (`apps/admin`)

Auth model: password login → mandatory TOTP MFA (`aal2` enforced by `requireAdminRole` / `requireAdminPermission` in `lib/admin-auth.ts`). Roles: `super_admin`, `ops_admin`, `finance_admin`, `support_agent`, `analyst`.

### Admin auth

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/login` | POST | Email+password sign-in. Verifies admin membership before returning TOTP challenge or onboarding factor. Protected routes require `aal2`. |
| `/api/auth/mfa/verify` | POST | Verifies 6-digit TOTP code against a factor/challenge and promotes session to `aal2`. |
| `/api/auth/logout` | POST | Signs out and redirects to `/login`. |
| `/api/auth/password` | POST | Rotates signed-in admin's password (`aal2` required, re-verifies current password on isolated client). |

### Staff management (`super_admin` only, `aal2`)

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/staff` | GET | Lists all staff with roles, derived permissions, TOTP enrollment flag (`mfa_enrolled`), and workload (`open_tickets`, `actions_7d`). Rate-limited (`rl:admin:staff-read`). |
| `/api/staff` | POST | Creates an admin auth user + assigns roles transactionally via `set_admin_user_roles` RPC (rolls back auth user on failure). Rate-limited (`rl:admin:staff-write`). |
| `/api/staff` | PATCH | Updates an existing staff member's roles via `set_admin_user_roles`. Rate-limited (`rl:admin:staff-write`). |
| `/api/staff/[id]` | DELETE | Deactivates an admin (`deactivateAdmin`: strips roles, demotes profile, revokes sessions, bans auth user). |
| `/api/staff/[id]` | POST | Account recovery action: `reset_link` (one-time set-password link) or `reset_mfa` (drops TOTP factors for re-enrollment). |

### Tickets, quality & moderation

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/tickets` | GET | Paginated support ticket list with optional `status` filter (domain `listTickets`). |
| `/api/tickets/[id]` | GET | Single ticket detail. |
| `/api/tickets/[id]` | PATCH | Updates ticket status (`in_review`/`resolved`/`closed`) and/or assignee. |
| `/api/tickets/[id]/actions` | POST | Ticket macro actions (`can_manage_tickets`): `refund`, `credit`, `penalize`, `note` with full audit logging. |
| `/api/tickets/export` | GET | Formula-safe CSV export of support tickets (up to `EXPORT_ROW_CAP`; `super_admin`, `support_agent`, `analyst`). |
| `/api/ratings/actions` | POST | Quality actions on low-rated reviews: `warn`, `open_ticket`, `restrict_category` (`can_manage_users` — intentional, see **Known scope decisions**). |
| `/api/moderation/reports/[id]` | POST | Records moderation verdict on a `user_reports` item (`can_manage_users`, `resolveUserReport`). |

### KYC, providers & customers

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/kyc` | GET | Lists providers pending KYC review. |
| `/api/kyc/[id]` | GET | Provider KYC detail incl. 1-hour signed document URLs from private `provider_documents` bucket. |
| `/api/kyc/[id]` | POST | Approve / reject / request-documents decision (`can_manage_kyc`). |
| `/api/providers` | GET | Paginated provider list with optional `kyc_status` filter. |
| `/api/providers/[id]` | GET | Full provider detail for ops. |
| `/api/providers/[id]` | PATCH | Block/unblock (`admin_set_provider_blocked`), add ops note (`admin_add_provider_note`), configure categories + service areas. |
| `/api/providers/export` | GET | Formula-safe CSV export of provider directory (`super_admin`, `ops_admin`, `analyst`). |
| `/api/customers/export` | GET | Formula-safe CSV export of customer directory (`super_admin`, `support_agent`, `analyst`). |

### Bookings, catalogue & assignment

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/bookings` | GET | Paginated booking list. |
| `/api/bookings/[id]/assignment-options` | GET | Candidate providers for manual/ML-strategy assignment via `AssignmentEngine.getCandidates`. |
| `/api/bookings/[id]/assign` | POST | Assigns/reassigns a provider via `AssignmentEngine`, generates start-code OTP if needed, pushes notification, writes audit log. |
| `/api/bookings/[id]/reschedule` | POST | Admin booking reschedule (`can_manage_bookings`) with required reason and audit log. |
| `/api/bookings/[id]/status` | POST | Manual booking status override (`can_manage_bookings`, transition-validated via `setBookingStatus`). |
| `/api/bookings/[id]/payout-hold` | POST | Places or releases a manual payout hold on a booking (`can_manage_payments`, `setPayoutHold`). |
| `/api/bookings/export` | GET | Formula-safe CSV export (≤10k rows; `super_admin`, `ops_admin`, `finance_admin`, `analyst`). |
| `/api/services/media` | POST | Sniffed catalogue image upload (`category` \| `subcategory` \| `sku`, `can_manage_bookings`) to `service-media` bucket. |

### Financials & exports

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/financials/payout` | POST | Triggers single-provider or batch payout (`can_manage_payments`, rate-limited `rl:admin:payout`) via `releaseProviderEarnings`. |
| `/api/financials/connect-link` | POST | Generates a Stripe Connect onboarding link for a provider (`CONNECT_ONBOARD_LINK`). |
| `/api/financials/ledger-settlement` | POST | Records an off-Stripe provider bank-transfer settlement against `provider_ledger` cash-commission debt (`can_manage_payments`, capped at owed balance). |
| `/api/payments/[id]/refund` | POST | Issues a full or partial Stripe refund against a booking's latest card payment (`can_manage_payments`, rate-limited, optionally cancels booking). |
| `/api/payments/export` | GET | Formula-safe CSV export of payments ledger (`super_admin`, `finance_admin`, `analyst`). |
| `/api/payouts/export` | GET | Formula-safe CSV export of provider payouts (`super_admin`, `finance_admin`, `analyst`). |
| `/api/refunds/export` | GET | Formula-safe CSV export of refunds (`super_admin`, `finance_admin`, `analyst`). |

### Ops, cron & infra

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/audit/export` | GET | Formula-safe CSV export of admin action logs via `get_admin_action_logs` RPC (`can_view_audit_log`). |
| `/api/cron/aggregate` | GET / POST | **Bearer `CRON_SECRET`** scheduler entrypoint for `aggregateDashboardStats`; 503 when unset. |
| `/api/cron/backfill-metrics` | GET | **Bearer `CRON_SECRET`** backfills daily metrics (`compute_daily_metrics` RPC over `from..to`, max 400 days). |
| `/api/cron/purge-dbs-scans` | GET / POST | **Bearer `CRON_SECRET`** purges DBS certificate scans >30 days post-KYC decision and prunes old Firestore status mirror nodes. |
| `/api/monitoring` | POST | Sentry tunnel — identical implementation to customer/provider apps. |
| `/api/csp-report` | POST | CSP report collector (same as other apps). |

---

## Cross-cutting conventions

- **Validation**: every mutating handler parses input with Zod; failures return flattened field errors with 400. Apps also validate runtime env on server boot (`validateRuntimeEnv`).
- **Auth**: session-based (`getSupabaseServer().auth.getUser()`); privileged writes go through `createServiceRole()` after ownership/role re-checks. Admin routes additionally enforce TOTP MFA (`aal2`).
- **Rate limiting**: Upstash sliding-window limiters (with fail-closed 503 on `/api/monitoring` when Redis is unset).
- **Idempotency**: Stripe webhook uses `stripe_webhook_events` claim table with 5-min stale takeover; initial booking intents (`urban-assist:booking:{id}:initial-intent:{amount}`), tips (`Idempotency-Key` or deterministic key), payouts (`transfer_group: booking:{id}`), and refunds all use Stripe idempotency keys.
- **Money safety**: terminal payment statuses are never regressed; partial refunds and disputes place payout holds; holds release only on won disputes; tips bypass booking payouts.
- **Audit**: admin mutations call `append_admin_action_log`; money webhooks write `audit_log`.
- **Unauthenticated endpoints** (by design): `/api/auth/start`, `/api/stripe/webhook` (signature-verified), `/api/voice/inbound` (Twilio signature-verified), `/api/postcode/[code]` (rate-limited lookup), `/api/monitoring` + `/api/csp-report` (rate-limited/capped telemetry), `/api/cron/*` (`CRON_SECRET` Bearer), `/api/revalidate` (`REVALIDATE_SECRET` Bearer), `/api/platform-status` (customer + provider), `/api/health` (provider).

### Known scope decisions

- `POST /api/ratings/actions` gating on `can_manage_users` is **INTENTIONAL** (owner confirmed; quality follow-ups owned by the support/customer role).

### Reviewing new API routes

New routes under `apps/*/app/api/**/route.ts` default to gated. Any intentionally public route needs an `ALLOWLIST` entry in `e2e/tests/route-surface.security.e2e.spec.ts` plus this file updated in the same PR.

---

## 4. Supabase Edge Functions (`supabase/functions/`)

Deno functions at `/functions/v1/<name>`. Deployed with `--no-verify-jwt`. Authorized by `EDGE_FUNCTION_SECRET` (via `x-edge-function-secret` or `Authorization: Bearer`) or `SUPABASE_SERVICE_ROLE_KEY` bearer. All functions wrap outbound `fetch` calls with explicit `AbortSignal.timeout` bounds (`timedFetch(15_000)` / `FCM_TIMEOUT_MS = 10_000`) and report unhandled or downstream failures to Sentry via `_shared/sentry.ts` (PII-scrubbed envelopes).

### `match-cascade`

| Aspect | Detail |
| --- | --- |
| Trigger | DB webhook on booking insert (`?mode=kickoff`) and `pg_cron` every minute (`?mode=tick`, default) |
| Auth | Edge secret / service role |
| What it does | **tick**: expires pending offers past `responds_by` (90s TTL) and cascades onward, then runs an orphan sweeper over `pending_match` bookings older than 30s (`ORPHAN_GRACE_MS`) with no `'pending'` offer to either issue a new offer or transition to `unmatched`. **kickoff**: starts dispatch for one booking. |
| Candidate selection & locking | Active `provider_services` → online (Redis + 60s DB fallback), live (`last_seen_at`), available (`time_off`/`availability_slots`), KYC approved, not blocked, registration complete, training-gated passed, not previously offered. Redis lock `lock:booking:{id}` + pending-offer existence check prevent duplicate offers. |

### `payment-release`

| Aspect | Detail |
| --- | --- |
| Trigger | `pg_cron` / trusted scheduler; optional `{ "booking_id": "<uuid>" }` body, otherwise scans oldest 50 eligible completed bookings |
| Auth | Edge secret (`x-edge-function-secret` or `Authorization: Bearer`) / service role; 503 if Stripe unconfigured |
| What it does | Claims via `claim_booking_payout`, checks `stripe.transfers.list({ transfer_group: 'booking:{id}', limit: 1 })` to adopt any already-minted transfer before creating one (matching app payouts), uses Stripe SDK `23.1.0` (`2026-10-28.endive`, 20s timeout, 2 retries), records `stripe_transfer_id` even if post-transfer DB update fails, reconciles offset reversals, and reports failures to Sentry. |

### `notification-dispatch`

| Aspect | Detail |
| --- | --- |
| Trigger | `pg_cron` / trusted scheduler |
| Auth | Edge secret / service role; 503 `fcm_not_configured` without Firebase service account |
| What it does | Sends durable `notifications` rows via FCM HTTP v1 (batches of 25, max 5 attempts). OAuth + FCM HTTP calls enforce 10s `AbortSignal.timeout`. Deletes dead tokens on 404/`UNREGISTERED`/`INVALID_ARGUMENT`. Emits a scrubbed Sentry alert whenever a notification is marked `failed` (`warning` while retryable, `error` at `MAX_ATTEMPTS`). |

---

## 5. Rate limits (Upstash sliding windows)

All limiters live in `packages/integrations/src/redis/rate-limit.ts` and never fail open: with Upstash configured they are shared sliding windows, otherwise a per-instance in-memory fallback (`hasSharedRateLimit()` distinguishes). Only the Sentry tunnel fails closed with 503 without Upstash.

| Limiter (prefix) | Limit | Keyed by | Applied at |
| --- | --- | --- | --- |
| `rl:otp:ip` | 30 / 15 min | trusted client IP | customer+provider `/api/auth/start` (skipped if no trusted IP) |
| `rl:otp:phone` | 5 / 15 min | E.164 phone / `job-start:{user}:{booking}` | customer+provider `/api/auth/start`, provider job start-code verify |
| `rl:otp:phone:daily` | 12 / 24 h | E.164 phone | customer+provider `/api/auth/start` |
| `rl:admin:login` | 10 / 15 min | ip+email | admin `/api/auth/login` |
| `rl:admin:login:ip` | 20 / 15 min | trusted IP | admin `/api/auth/login` |
| `rl:admin:mfa` | 5 / 15 min | user id | admin `/api/auth/mfa/verify` |
| `rl:admin:password` | 5 / 15 min | user id | admin `/api/auth/password` |
| `rl:write:*` | 30 / 15 min | user id | reviews, support, messages, quote, report, fcm-token |
| `rl:lookup` | 60 / 15 min | trusted IP | postcode lookup |
| `rl:booking:create` | 10 / 1 h | user id | POST `/api/bookings` |
| `rl:chef:create` | 5 / 1 h | user id | POST `/api/chef-bookings` |
| `rl:offer:respond` | 20 / 1 h | provider id | PATCH `/api/offers/[id]` |
| `rl:payment:intent` | 10 / 15 min | user id | POST `/api/tips`, `/api/bookings/[id]/pay` |
| `rl:stripe:payout` | 5 / 1 h | provider id | POST `/api/stripe/payout` |
| `rl:stripe:connect` | 10 / 15 min | user id | Stripe Connect onboarding/dashboard |
| `rl:provider:photo` | 20 / 1 h | user id | POST `/api/jobs/[id]/photo` |
| `rl:provider:location` | 120 / 15 min | provider id | POST `/api/location` |
| `rl:account:export` | 3 / 1 h | user id | POST `/api/account/export` |
| `rl:admin:export` | 10 / 15 min | admin user id | admin `/*/export` CSV routes |
| `rl:admin:refund` | 20 / 15 min | admin user id | POST `/api/payments/[id]/refund` |
| `rl:admin:payout` | 10 / 15 min | admin user id | POST `/api/financials/payout` |
| `rl:admin:staff-read` | 30 / 15 min | admin user id | GET `/api/staff` |
| `rl:admin:staff-write` | 20 / 15 min | admin user id | POST / PATCH `/api/staff` |
| `rl:csp:report` | 30 / 1 min | trusted IP / fallback | all three `/api/csp-report` collectors |
| `rl:sentry:tunnel` | 120 / 1 min | trusted proxy headers | all three `/api/monitoring` tunnels (fails closed without Upstash) |

---

## 6. Domain & integration layer behind the APIs

- **Stripe (`packages/integrations/src/stripe`)**: SDK `23.1.0`, API `2026-10-28.endive`, `timeout: 20_000`, `maxNetworkRetries: 2`, idempotency keys on `createBookingIntent` & `createTipIntent`, Connect payouts sharing `transfer_group: booking:{id}` with `payment-release`.
- **Resend (`packages/integrations/src/resend`)**: `sendEmail()` with `AbortSignal.timeout(10_000)` mapping timeouts to `'resend_timeout'`.
- **Firebase (`packages/integrations/src/firebase`)**: `sendPush()` + OAuth token fetch with `AbortSignal.timeout(10_000)` and per-token error isolation; RTDB status audit log (`appendBookingStatus`).
- **Postcode (`packages/integrations/src/postcode`)**: `lookupPostcode()` with `AbortSignal.timeout(5_000)` on `postcodes.io` and `getAddress.io`, plus Redis caching.
- **Runtime Env (`packages/utils/src/env-schema.ts`)**: `validateRuntimeEnv()` executed in each app's `instrumentation.ts` on Node server boot (skipped during `next build`).
