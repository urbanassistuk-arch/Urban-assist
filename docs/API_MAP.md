# API Map — Urban Assist

Every HTTP route in the monorepo (Next.js App Router `route.ts` handlers), grouped by app.
All routes are Next.js Route Handlers under `/api`. Auth = Supabase session cookie unless noted.

Shared packages used throughout:

- `@urban-assist/db/server` — `getSupabaseServer()` (session client) / `createServiceRole()` (admin client)
- `@urban-assist/domain` — business logic (bookings, payments, matching, reviews, etc.)
- `@urban-assist/integrations` — Stripe, Redis/Upstash rate limits, Firebase, postcode lookup
- `@urban-assist/utils` — phone normalisation, IP extraction, rate-limit keys

---

## 1. Customer app (`apps/customer`)

### Auth

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/start` | POST | Starts phone OTP login/signup. UK (+44) and India (+91) mobiles only. Rate-limited per IP (30/15min, only if trusted IP) **and** per phone number (5/15min). Looks up existing role via `role_for_phone` RPC — returns 403 `wrong_app` if the number belongs to a non-customer account. Passes referral code into signup metadata. |
| `/api/auth/wrong-app` | GET | Signs out the session and redirects to `/login?error=wrong_app`, preserving any `redirect` param. Used when a non-customer account lands in this app. |

### Bookings & payments

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/bookings` | POST | Creates a booking via domain `createBooking` (price calc, promo code, wallet application, preferred provider). Requires either `provider_service_id` or `service_sku_id`. Rate-limited per user (`bookingCreateRateLimit`). Payment method: `card` \| `cash`. |
| `/api/bookings/[id]/pay` | POST | Recovers an interrupted card payment: re-uses a still-confirmable Stripe PaymentIntent, heals a succeeded-but-unrecorded payment row (missed webhook), or issues a fresh intent. Returns `client_secret`. Answers `{ status: 'processing' }` (no secret) while an async rail is in flight so the client stands down instead of double-confirming. Card bookings only; rejects cancelled bookings; 503 when Stripe unconfigured. |
| `/api/bookings/[id]/cancel` | POST | Cancels own booking via domain `cancelBooking` with optional reason (max 200 chars). 403 forbidden / 404 not found / 400 otherwise. |
| `/api/bookings/[id]/reschedule` | POST | Reschedules own booking to a new ISO datetime via domain `rescheduleBooking`. |
| `/api/bookings/[id]/retry` | POST | Re-runs dispatch/matching for an unmatched booking via domain `retryMatching`. |
| `/api/cash-confirm` | POST | Confirms cash collection for a booking (either party can flip it paid) via domain `confirmCashPayment`. |
| `/api/tips` | POST | Creates a Stripe Connect tip PaymentIntent routed to the assigned provider's connected account (min £1). Verifies booking ownership + provider payout setup; rate-limited per user. Returns `clientSecret` + `paymentIntentId`. No `payments` row is created (tips are settled purely by webhook metadata). Tips stay card-only (legacy Card Element) — wallet/redirect methods are unverified for destination charges. |
| `/api/stripe/webhook` | POST | **Unauthenticated** Stripe webhook (signature-verified). Settles card payments. Handles: `payment_intent.succeeded` (marks payment succeeded from `pending`/`authorized`/`failed` — heals a failed row when the retry lands on the same intent; never regresses `succeeded`/`refunded`; tips tracked separately), `payment_intent.payment_failed`, `payment_intent.processing` (acknowledged; row stays `pending` until settlement — payout stays gated on `succeeded`), `charge.refunded` (full refund → `refunded`; partial → payout hold), `charge.dispute.created` (payout hold), `charge.dispute.closed` (release hold only if won/warning_closed). Idempotent via `stripe_webhook_events` claim table with 5-min stale-claim takeover; writes `audit_log` rows for money events. |
| `/api/quote` | POST | Display-only price quote using the exact same `computeNetServicePrice` math as booking creation, so the "Pay £X" button matches the Stripe intent. Returns `base_pence` + `net_pence`. |

### Social / support

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/reviews` | POST | Submits a 1–5 star review + optional comment on a completed booking via domain `submitReview`; 409 on duplicate. |
| `/api/chef-bookings/[id]/review` | POST | Rates a completed chef booking (1–5 + optional comment) into `chef_reviews` via service role after an explicit `customer_id` ownership check (RLS alone also admits admins); 404 not-own, 409 `not_completed` / `already_reviewed`. Rate-limited `rl:write:reviews`. |
| `/api/messages` | POST | Sends an in-booking chat message (≤2000 chars) via domain `sendBookingMessage`; participation checked server-side. |
| `/api/support` | POST | Opens a support ticket (category, description ≥10 chars, optional booking ref + evidence URL). Booking ownership verified; webhook fired by DB trigger/pg_net. |
| `/api/referrals/code` | POST | Get-or-create the caller's referral code (creation needs service role because RLS is SELECT-only on referrals). |

### Account

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/account/export` | POST | GDPR data export — downloads all user data as JSON attachment via domain `exportUserData`. |
| `/api/account/delete` | POST | GDPR account deletion via domain `deleteUserAccount`; 409 with reason if blocked (e.g. open jobs). |
| `/api/account/email` | POST | Updates `profiles.email` (service-role write; column excluded from client UPDATE grants). |

### Device / infra

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/fcm-token` | POST | Registers an FCM push token (+optional device label) for the signed-in user. |
| `/api/firebase/token` | POST | Mints a Firebase custom token for the Supabase user (Realtime DB auth). 503 if Firebase fails. |
| `/api/postcode/[code]` | GET | Postcode lookup (lat/lng via integrations/postcode); 404 on invalid postcode. |
| `/api/monitoring` | POST | Hand-written **Sentry tunnel** (unauthenticated). Pins relay to the configured DSN only (no cross-tenant relay), rate-limits via Upstash (fails closed 503 without it), caps body at ~1MB, forwards envelopes to Sentry. Exists because ad blockers block sentry.io directly. |
| `/api/csp-report` | POST | **Unauthenticated** CSP violation report collector. Nothing persisted — trimmed fields logged for log-drain aggregation. Caps body 16KB, max 10 entries, fields ≤300 chars. Always returns 204. |

---

## 2. Provider app (`apps/provider`)

### Auth & registration

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/start` | POST | Phone OTP for providers (UK + India mobiles). Per-phone rate limit. Pre-OTP role gate via `role_for_phone` RPC → 403 `wrong_app` for customer numbers. Signup metadata carries `role: 'provider'` so the `handle_new_user` trigger creates a provider profile. |
| `/api/auth/wrong-app` | GET | Twin of customer version — signs out, redirects to provider `/login?error=wrong_app`. |
| `/api/register` | POST | Completes sole-trader onboarding after OTP: full name, email, DOB (18+ check), business name, NINO (regex-validated), UTR (optional 10-digit), experience, bio, UK postcode (geocoded via postcode lookup), travel radius (1–50 mi), bank sort code (6 digits) + account number (8 digits). Writes profile + `provider_sensitive_details` + initial `provider_location`. Hard role gate: profile must already have `role='provider'` — this endpoint never grants the role. Sets `registration_completed=true`. |

### Job lifecycle

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/offers/[id]` | PATCH | Accept/decline a dispatched job offer via domain `respondToOffer` (rate-limited per user). Tracks accept/decline/blocked-by-training analytics events. 409 on schedule conflict. |
| `/api/offers/[id]/expire` | POST | Expires a stale offer so dispatch cascades onward. Ownership-checked (only the offered provider may expire their own offer). |
| `/api/jobs/[id]/status` | PATCH | Moves a job through `on_the_way → arrived → in_progress`. `in_progress` requires the 4-digit customer start code verified by `verify_booking_start_code` RPC (rate-limited per user+job). Cancellation requires a reason ≥3 chars. Inserts a customer notification on every change. |
| `/api/jobs/[id]/complete` | POST | Completes a job from `in_progress`: multipart form with required notes (≤2000 chars) + optional photo (jpeg/png/webp, ≤10MB) uploaded to Storage bucket `completion-photos`. Writes completion report JSON, appends Firebase booking status event, notifies customer; rolls back the photo upload if the status update conflicts. |
| `/api/online` | POST | Toggles provider availability (`is_online` + `last_seen_at`). Service-role write because those columns were removed from client UPDATE grants. |
| `/api/location` | POST | Upserts live GPS position into `provider_location` **and** mirrors it into the Redis cache (`providerLocKey`) used by the match cascade; Redis failure is logged but ignored. |

### Earnings & payouts

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/earnings/balance` | GET | Commission-net **releasable** balance mirroring `claim_booking_payout` eligibility exactly: only completed bookings with at least one *succeeded card* payment (judged on the `payments` row), payout holds excluded, active claim leases excluded (failed payouts stay claimable). Returns `balance_pence` + per-booking commission splits for all completed bookings. Commission rates are service-role-only so this must be computed server-side. |
| `/api/stripe/payout` | POST | Self-service payout request via `releaseProviderEarnings` (amount derived from completed bookings + settled payments; body amount ignored). |
| `/api/stripe/connect/onboard` | POST | Creates a Stripe Express onboarding link (return URL `/earnings`); writes `profiles.stripe_account_id` with service role. |
| `/api/stripe/connect/dashboard` | POST | Creates a Stripe Express dashboard login link for the provider's connected account. |

### KYC & training

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/kyc/verify` | POST | Submits documents for review: sets `kyc_status='pending'` + background-check consent, then runs `submitProviderDocumentsForReview`. |
| `/api/training/[itemId]/quiz` | GET | Returns quiz questions for an active training item (**never** includes `correct_index`) + pass score. |
| `/api/training/[itemId]/quiz` | POST | Scores answers server-side (`scoreQuizAttempt`); requires answers for all questions. Records attempt; on pass upserts `provider_training_completions` and refreshes training eligibility snapshot; tracks pass/fail analytics. |
| `/api/training/[itemId]/complete` | POST | Marks a training item done/undone. Quiz modules cannot be self-attested (must pass `/quiz`); non-quiz items allow self-attestation with optional score ≥ pass score. Refreshes eligibility snapshot. |

### Shared twins of customer routes

Identical handlers (participation checks inside domain functions make them role-agnostic):
`/api/messages` (send chat msg) · `/api/reviews` (submit rating) · `/api/support` (open ticket, verifies `provider_id` instead of `customer_id`) · `/api/cash-confirm` · `/api/fcm-token` · `/api/firebase/token` · `/api/account/export` · `/api/account/delete` · `/api/monitoring` (Sentry tunnel) · `/api/csp-report`.

---

## 3. Admin app (`apps/admin`)

Auth model: password login → mandatory TOTP MFA (aal2 enforced by `requireAdminRole` / `requireAdminPermission` in `lib/admin-auth.ts`). Roles: `super_admin`, `ops_admin`, `finance_admin`, `support_agent`, `analyst`.

### Admin auth

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/auth/login` | POST | Email+password sign-in. Verifies admin membership first (signs out non-admins). If a verified TOTP factor exists → starts challenge, returns `mfa_required`. Otherwise enrolls a new TOTP factor (cleans stale unverified ones) and returns QR + secret for enrollment. Session cookie is set *before* MFA (aal1); protected routes require aal2. |
| `/api/auth/mfa/verify` | POST | Verifies the 6-digit TOTP code against a factor/challenge; re-checks admin membership; audits the login. Promotes session to aal2. |
| `/api/auth/logout` | POST | Signs out and redirects to `/login`. |
| `/api/auth/password` | POST | Rotates the signed-in admin's password (min 12 chars, must differ from current). Full aal2 admin gate; re-verifies current password on a throwaway Supabase client so the aal2 cookie isn't clobbered. |

### Staff management (super_admin only)

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/staff` | GET | Lists all staff with roles, derived permissions, and workload (open tickets assigned, audit actions last 7d). |
| `/api/staff` | POST | Creates an admin auth user + assigns roles transactionally via `set_admin_user_roles` RPC (rolls back the auth user if assignment fails). Accepts explicit roles or maps legacy permission flags to roles (defaults to `analyst`). Password min 12 chars. |
| `/api/staff` | PATCH | Changes an existing staff member's roles via the same RPC. |

Requires aal2 super_admin (checked inline via MFA assurance level).

### Tickets & quality

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/tickets` | GET | Paginated support ticket list with optional `status` filter (domain `listTickets`). |
| `/api/tickets/[id]` | GET | Single ticket detail. |
| `/api/tickets/[id]` | PATCH | Update ticket status (`in_review`/`resolved`/`closed`) and/or assignee. |
| `/api/tickets/[id]/actions` | POST | Ticket macro actions (permission `can_manage_tickets`): • **refund** — Stripe refund (full remaining balance or partial, idempotency-keyed on refunded snapshot); marks payment `refunded` when fully consumed; optionally cancels booking (default: auto-cancel on full refund); logs analytics + `DISPUTE_REFUND` admin action. • **credit** — inserts wallet credit (≤£500) into `wallet_ledger` + notification + `WALLET_GRANT` audit. • **penalize** — writes PENALTY note to `provider_admin_notes` + analytics + `PENALIZE_PROVIDER` audit. • **note** — internal note in analytics + `ADD_DISPUTE_NOTE` audit. All append IP/user-agent action logs. |
| `/api/ratings/actions` | POST | Quality actions on low-rated reviews: `warn`, `open_ticket`, `restrict_category` (via `runQualityAction`). Gated on `can_manage_users` — intentional, see **Known scope decisions**. |

### KYC review

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/kyc` | GET | Lists providers pending KYC review. |
| `/api/kyc/[id]` | GET | Provider KYC detail incl. documents with 1-hour signed URLs from private `provider_documents` storage bucket. |
| `/api/kyc/[id]` | POST | Approve / reject / request-documents decision (permission `can_manage_kyc`). |

### Providers

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/providers` | GET | Paginated provider list with optional `kyc_status` filter. |
| `/api/providers/[id]` | GET | Full provider detail for ops. |
| `/api/providers/[id]` | PATCH | Mutations: • **block/unblock** with reason (`can_manage_providers`, via `admin_set_provider_blocked` RPC) • **note** (`super_admin`/`ops_admin`/`support_agent`, `admin_add_provider_note`) • **configure** categories + service areas (postcode patterns). |

### Bookings & assignment

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/bookings` | GET | Paginated booking list. |
| `/api/bookings/[id]/assignment-options` | GET | Candidate providers for manual/ML-strategy assignment via `AssignmentEngine.getCandidates`; empty list once a booking is in progress/completed. |
| `/api/bookings/[id]/assign` | POST | Assigns a provider via `AssignmentEngine` (`manual_admin` or `ml_recommendation` strategy). Generates start-code OTP optionally; sends FCM push ("New booking"/"Booking reassigned"); requires override reason (≥3 chars) when assigning someone other than the customer's preferred pro; writes admin action log. 409 on already-assigned/not-assignable. |
| `/api/bookings/export` | GET | CSV export (≤10k rows) with filter support; formula-injection-safe CSV cells (`=+-` prefixed values escaped). Roles: super/ops/finance admin + analyst. |

### Financials

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/financials/payout` | POST | Trigger payouts (permission `can_manage_payments`): single provider by `providerId` **or** `batch:true` over every provider with completed bookings (per-provider errors isolated). Amounts derived server-side by `releaseProviderEarnings`. Logs `PAYOUT_TRIGGER` / `PAYOUT_BATCH_TRIGGER`. |
| `/api/financials/connect-link` | POST | Generate a Stripe Connect onboarding link on behalf of a provider (returns them to the provider app's `/earnings`). Logs `CONNECT_ONBOARD_LINK`. |

### Ops / infra

| Endpoint | Method | What it does |
| --- | --- | --- |
| `/api/audit/export` | GET | CSV export of admin action logs (≤10k rows) filtered by action type, entity type, actor, date range via `get_admin_action_logs` RPC. Roles that hold `can_view_audit_log`. |
| `/api/cron/aggregate` | GET/POST | Scheduler entrypoint for dashboard stats aggregation (`aggregateDashboardStats`). **Not** session-auth — Bearer `CRON_SECRET` shared secret; 503 when unset. |
| `/api/monitoring` | POST | Sentry tunnel — identical implementation to customer/provider apps. |
| `/api/csp-report` | POST | CSP report collector (same as other apps). |

---

## Cross-cutting conventions

- **Validation**: every mutating handler parses input with Zod; failures return flattened field errors with 400.
- **Auth**: session-based (`getSupabaseServer().auth.getUser()`); privileged writes go through `createServiceRole()` but always re-check ownership/role in the handler or domain layer. Admin routes additionally enforce MFA (aal2).
- **Rate limiting**: Upstash limiters where cost/abuse matters — OTP send (IP + phone), booking creation, tips, offer responses, job-start codes, Sentry tunnel (fails closed).
- **Idempotency**: Stripe webhook uses a claim table with unique-violation dedupe and 5-minute claim takeover; refunds use Stripe idempotency keys derived from refund snapshots.
- **Money safety**: terminal payment statuses are never regressed; partial refunds and disputes place payout holds (`set_booking_payout_hold`); holds release only on won disputes; tips bypass booking payouts entirely.
- **Audit**: admin mutations write `append_admin_action_log` with actor, role, IP, user-agent; money webhooks write `audit_log`.
- **Unauthenticated endpoints** (by design): `/api/auth/*`, `/api/stripe/webhook` (signature-verified), `/api/postcode/[code]` (public coverage lookup, `rl:lookup` rate-limited), `/api/monitoring` + `/api/csp-report` (browser-origin collectors, size-capped), `/api/cron/aggregate` (secret-verified), `/api/platform-status` (customer + provider; maintenance flag/message/min build only, settings cached 30s server-side, so no per-poll DB cost and no rate-limit row), `/api/revalidate` (customer; Bearer `REVALIDATE_SECRET`, 401 wrong bearer / 503 unset).

### Known scope decisions

- `POST /api/ratings/actions` gating on `can_manage_users` is **INTENTIONAL** (owner confirmed; quality follow-ups owned by the support/customer role). A future users-vs-tickets role split must not silently re-scope it — re-decide explicitly and update this note.

### Reviewing new API routes

New routes under `apps/*/app/api/**/route.ts` default to gated. A public route needs an `ALLOWLIST` entry with a non-empty reason (narrowest expect list) plus this file's unauthenticated list + rate-limit row updated in the same PR. See the "New route checklist" in the `e2e/tests/route-surface.security.e2e.spec.ts` header comment (mirrored in `.github/pull_request_template.md`).

---

## 4. Supabase Edge Functions (`supabase/functions/`)

Deno functions at `/functions/v1/<name>`. All are machine-to-machine — authorized by either the shared `EDGE_FUNCTION_SECRET` (header `x-edge-function-secret` or `Authorization: Bearer`) or the Supabase service-role key as bearer. Deployed with `--no-verify-jwt`; they do their own auth.

### `match-cascade`

| Aspect | Detail |
| --- | --- |
| Trigger | DB webhook on booking insert (`?mode=kickoff`) and cron every minute (`?mode=tick`, default) |
| Auth | Edge secret / service role |
| What it does | The dispatch engine. **tick**: finds pending offers past `responds_by`, expires them (conditional update = claim), cascades to the next provider per expired offer. **kickoff**: starts dispatch for one booking. |
| Candidate selection | Active `provider_services` in the booking's category → filters: online (Redis first, DB fallback, cached 60s), KYC approved, not blocked, registration complete, not previously offered this booking, training-gated categories passed. Scores candidates: `distance(0–15km → 0..1) × 0.5 + rating_avg/5 × 0.3 + acceptance_rate × 0.2`, takes top 20. |
| Offer | Inserts one `booking_offers` row (rank = previous count + 1, 90s `responds_by` TTL), mirrors to Redis `offer:active:{bookingId}` (90s), inserts `offer.new` notification row. No eligible candidate → booking marked `unmatched`. |
| Concurrency | Redis lock `lock:booking:{id}` (5s TTL) prevents double-dispatch. |

### `payment-release`

| Aspect | Detail |
| --- | --- |
| Trigger | Trusted scheduler; optional `{ "booking_id": "<uuid>" }` body for a single release, otherwise scans oldest 50 completed bookings |
| Auth | Edge secret / service role; 503 if Stripe unconfigured |
| What it does | Per booking: claims via `claim_booking_payout` RPC (state machine: `claimed` → Stripe transfer → `paid`). Idempotent — a `paid` claim short-circuits with 200. Creates GBP Stripe Connect transfer keyed `urban-assist:booking:{id}:payout:v1`; on success updates the payout row + sends `payment.released` notification; on failure marks payout `failed` with reason and returns 502. Ineligible bookings (refunded/held payouts, missing Stripe account) return 409 `payout_not_eligible` / `provider_stripe_account_missing`. Batch response reports `scanned/released/processing/skipped`. |

### `notification-dispatch`

| Aspect | Detail |
| --- | --- |
| Trigger | Trusted scheduler |
| Auth | Edge secret / service role; 503 `fcm_not_configured` without Firebase service account |
| What it does | Sends durable `notifications` rows to FCM. Batches 25, max 5 attempts each. Claims rows optimistically (`pending`/`failed`, or `processing` stale >5min); OAuth via service-account JWT minted with RS256 (token cached ~1h); delivers FCM HTTP v1 messages with human-readable title/body per notification type; deletes dead tokens on UNREGISTERED/INVALID_ARGUMENT; marks sent/partial_delivery/failed with error ≤500 chars. |

### `support-ticket-webhook`

| Aspect | Detail |
| --- | --- |
| Trigger | pg_net Postgres trigger on new `support_tickets` insert |
| Auth | Bearer edge secret or service-role key only |
| What it does | Resolves the raiser's email via admin API and POSTs `{ ticket, user }` to `SUPPORT_NOTIFICATION_WEBHOOK` (Slack-style ops inbox). 502 when the downstream hook fails. No-op success when no hook configured. |

---

## 5. Rate limits (Upstash sliding windows)

All limiters live in `packages/integrations/src/redis/rate-limit.ts` and never fail open: with Upstash configured they are shared sliding windows, otherwise a per-instance in-memory fallback (`hasSharedRateLimit()` distinguishes). Only the Sentry tunnel fails closed with 503 without Upstash.

| Limiter (prefix) | Limit | Keyed by | Applied at |
| --- | --- | --- | --- |
| `rl:otp:ip` | 30 / 15 min | trusted client IP | customer+provider `/api/auth/start` (skipped if no trusted IP) |
| `rl:otp:phone` | 5 / 15 min | E.164 phone / `job-start:{user}:{booking}` | customer+provider `/api/auth/start`, provider job start-code verify |
| `rl:admin:login` | 10 / 15 min | ip+email | admin `/api/auth/login` |
| `rl:admin:mfa` | 5 / 15 min | user id | admin `/api/auth/mfa/verify` |
| `rl:write:*` | 30 / 15 min | user id | reviews, support, messages, quote |
| `rl:lookup` | 60 / 15 min | trusted IP | postcode lookup |
| `rl:booking:create` | 10 / 1 h | user id | POST `/api/bookings` |
| `rl:offer:respond` | 20 / 1 h | provider id | PATCH `/api/offers/[id]` |
| `rl:payment:intent` | 5 / 1 h | user id | POST `/api/tips` |
| `rl:sentry:tunnel` | 120 / 1 min | trusted proxy headers | all three `/api/monitoring` tunnels (fails closed without Upstash) |

---

## 6. Shared request contracts (`packages/types/src/api`)

Typed request shapes exported from `@urban-assist/types/api` (routes validate with Zod independently):

- `CreateBookingRequest` — service ref (`provider_service_id` xor `service_sku_id`), `address_id`, `scheduled_at`, `payment_method: 'card'|'cash'`, optional promo/notes
- `CreateReviewRequest` — `booking_id`, `rating`, optional comment
- `CashConfirmRequest` — `booking_id`
- `UpdateBookingStatusRequest` — `status`, optional cancellation reason

---

## 7. Middleware & server actions (non-HTTP surface, for completeness)

- **Middleware** (`apps/*/middleware.ts`) refreshes the Supabase session cookie on every non-API route and redirects unauthenticated users away from protected page prefixes (customer: `/about /account /book /bookings /cart /help /messages /notifications /referrals /reviews /saved`; public by design: `/browse`, `/providers`, `/`). The matcher explicitly excludes `/api` — every route handler does its own auth.
- **Admin server action** `syncDashboardStats()` (`apps/admin/app/(app)/actions.ts`) is the authenticated replacement for `/api/cron/aggregate`: same `aggregateDashboardStats()` logic but runs under the signed-in admin session so `CRON_SECRET` never reaches the browser.

---

## 8. Domain & integration layer behind the APIs

The route handlers are thin — the actual work lives in `packages/domain` and `packages/integrations`. This section maps which internal service each API calls into and what that service does.

### Stripe (`packages/integrations/src/stripe`)

| Function | Used by | Work |
| --- | --- | --- |
| `stripe()` / `stripeConfigured()` | all payment routes | Singleton SDK client, API version `2026-07-29.dahlia`; `stripeConfigured()` gates card flows. |
| `createBookingIntent` | POST `/api/bookings`, `/api/bookings/[id]/pay` | GBP PaymentIntent with `automatic_payment_methods`, metadata `{booking_id, customer_profile_id}`. |
| `createTipIntent` | POST `/api/tips` | Connect-routed tip: `transfer_data.destination` = provider account, `application_fee_amount: 0` (100% to provider), metadata `is_tip:'true'` — webhook keys off this. |
| `refundPaymentIntent` | admin ticket actions | Full/partial refund with caller-supplied idempotency key (derived from already-refunded snapshot). |
| `createPayoutOnboardingLink` | provider + admin connect-link routes | Creates an **Express** account (GB, individual, transfers+card capabilities) on first call, persists `profiles.stripe_account_id`, returns an `account_onboarding` link with expiry. |
| `createDashboardLoginLink` | provider dashboard route | Login link for existing connected account; throws when not connected. |
| `assertConnectPayoutReady` | payout release | Verifies `details_submitted` && `payouts_enabled`. |
| `releaseProviderEarnings` | provider self-payout + admin single/batch payout | Per completed booking: `claim_booking_payout` RPC → GBP transfer keyed `urban-assist:booking:{id}:payout:v1` → mark payout `paid` + notify. Held bookings (partial refund/dispute) are counted as `held`, not swallowed. |

### Firebase (`packages/integrations/src/firebase`)

| Function | Used by | Work |
| --- | --- | --- |
| `registerToken` | `/api/fcm-token` | Upserts into `fcm_tokens` (unique per token). |
| `createFirebaseCustomToken` | `/api/firebase/token` | Custom token minted from the service account for Realtime DB auth. |
| `sendPush` | admin assignment, job status changes | FCM HTTP v1 via hand-minted RS256 JWT → OAuth token (cached ~1h); fan-out to all devices of a profile, prunes dead tokens; no-ops without config. |
| `appendBookingStatus` | create/assign/status/complete/cancel paths | Appends an immutable status event to the Firebase Realtime DB booking audit trail (actor id/role/source recorded). |

### Redis cache (`packages/integrations/src/redis`)

| Key pattern | TTL | Written by / read by |
| --- | --- | --- |
| `provider:loc:{id}` | 5 min | provider `/api/location` writes; match-cascade reads (DB fallback) |
| `provider:online:{id}` | 60 s | match-cascade read-through |
| `offer:active:{bookingId}` | 90 s | offer issuance; cleared on accept/decline/expiry |
| `lock:booking:{id}`, `lock:offer:{id}` | 5 s NX locks | dispatch + accept serialization |
| postcode lookup cache | TTL.PROVIDER_LOC window | `/api/postcode/[code]` + registration geocode |

### Postcode (`packages/integrations/src/postcode`)

`lookupPostcode()` — normalises + regex-validates UK postcode, checks Redis cache, falls back to postcodes.io (lat/lng/ward/district/region), optionally enriches with address list via getAddress.io (`POSTCODE_LOOKUP_API_KEY`). Returns `null` for invalid/unfound.

### Domain services (`packages/domain`)

| Function | Backing API(s) | Core behaviour |
| --- | --- | --- |
| `computeNetServicePrice` | quote, createBooking | Resolves SKU/provider-service price (platform-managed SKU rates), **ownership-checks the address** against the caller (auth check deliberately outside the fail-open try/catch), applies active pricing modifiers (postcode prefix + London-hour + category) — modifier failures fail open to base price but always log. |
| `createBooking` | POST `/api/bookings` | Order of operations: block-card-if-no-Stripe → blocked-customer check → price → atomically reserve promo redemption → insert booking (dedupe index catches double-clicks) → Firebase status event → wallet debit (`apply_wallet_credit`) → PaymentIntent + payments row → **compensating rollback on any payment-setup failure** (wallet refund ledger row, booking cancelled, promo released) → only then `sendNextOffer` → analytics. |
| `confirmCashPayment` | both cash-confirm routes | Participation-checked (customer or provider of the booking); flips cash payment to succeeded. |
| `retryMatching` | retry route | Re-runs `sendNextOffer` for an unmatched booking after ownership check. |
| `cancelBooking` / `rescheduleBooking` | cancel/reschedule routes | Ownership + state-machine validated cancels/reschedules. |
| `updateJobStatus` | provider job-status route | Provider-scoped status transitions (`canProviderCancel` rules). |
| `respondToOffer` | PATCH `/api/offers/[id]` | Redis-locks the offer; ownership check; late-declines auto-expire + cascade; accepts re-load **training eligibility** then claim via `claim_booking_for_provider` RPC (advisory lock + real interval-overlap check using booking durations); schedule conflicts resolve the offer as rate-neutral system decline (`resolved_by_system`) and cascade onward before returning typed 409; lost races marked `taken_by_other`; success appends Firebase status + notifies customer. |
| `expireOfferIfStale` | expire route | Expires only if still pending past `responds_by`; cascades to next candidate. |
| `sendNextOffer` / `findCandidates` / `score` | matching internals | Same scoring formula as edge function (`dist 0.5 / rating 0.3 / acceptance 0.2`, 15 km falloff). |
| `submitReview` | reviews routes | Completed-booking + participation check; one review per booking (409 on repeat). |
| `sendBookingMessage` | messages routes | Participation-checked message insert. |
| `exportUserData` / `deleteUserAccount` | GDPR routes | Full JSON dump across owned tables; deletion blocked with reason while obligations exist (409). |
| `submitProviderDocumentsForReview` | KYC verify | Validates uploaded docs exist in storage, moves profile into review pipeline. |
| Admin services (`listBookings`, `listProviders`, `listPendingKyc`, `getProviderKyc`, tickets CRUD…) | admin GET/PATCH routes | Session-client queries guarded by RLS + role checks; mutations via service role after `requireAdminPermission`. |
| `track` | nearly every route | Writes `analytics_events` rows (best-effort). |

### Key DB RPCs invoked by APIs

`role_for_phone` · `redeem_promo_code` / `release_promo_code` · `apply_wallet_credit` · `claim_booking_for_provider` · `verify_booking_start_code` · `refresh_provider_training_eligibility` · `set_booking_payout_hold` / `clear_booking_payout_hold` · `claim_booking_payout` · `set_admin_user_roles` · `append_admin_action_log` · `admin_set_provider_blocked` · `admin_add_provider_note` · `get_admin_action_logs`.

### External services called at runtime

Stripe API (payments/transfers/accounts) · postcodes.io + getAddress.io (geodata) · FCM HTTP v1 + Google OAuth token endpoint · Upstash Redis REST · Sentry ingest envelope endpoint.
