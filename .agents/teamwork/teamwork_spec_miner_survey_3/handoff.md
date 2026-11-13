# Specification Survey & Hardening Blueprints Report

**Document ID**: `SURVEY-SPEC-APK-HARDENING-001`  
**Agent**: `teamwork_spec_miner_survey_3` (Specification Miner)  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Scope**: Urban Assist Provider APK Hardening (Hosted Capacitor 6 Shell)  
**Target Package**: `apps/provider` (`uk.co.urbanassist.provider`)  
**Status**: COMPLETE / VERIFIED  

---

## 1. Observation

### 1.1 Authoritative Specification Sources Observed
1. **Reverse-Engineered Urban Company Blueprints** (`docs/reverse-engineering/`):
   - `checkout-and-booking/booking-lifecycle-state-machine.md` (lines 7–16, 56–123, 149–177): 6-state distributed lifecycle (`REQUESTED`, `CONFIRMED`, `RESCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`). Post-order execution governed by Booking Post Request (BPR) engine (`/v2/delivery/bpr/`) with live map telemetry (`/v2/delivery/bpr/getMapUpdates`), visual proof-of-work (PoW) stories, and 5 multi-stage handshakes (Start-Job 4-digit OTP, Estimate/Base Price Closure Handshake, Pause-Job Handshake, End-Job Handshake Checklist, and Invoice Handshake).
   - `checkout-and-booking/cart-state-machine.md` and `cart-persistence-sqlite-schema.sql` (lines 12–59, 110–165): Local SQLite Android Room persistence (`UCDatabase`, `packageItems`, `questions`, `AppConfig`, `SearchTable`, `TaskTable`, `VideoSeenRequests`, `WebResourceTable`) with atomic item mutations (`quantity = quantity + 1`, `quantity = quantity - 1 WHERE quantity > 0`) and category/city locality isolation.
   - `api-contracts-and-network/api-payload-types.ts` (lines 20–48, 649–796): Standard success/error envelopes (`ApiSuccessEnvelope<T>`, `ApiErrorEnvelope`), `BookingStatus`, `PartnerDetail`, `ProofOfWorkItem`, `PerformHandshakeActionRequest/Response`.
   - `api-contracts-and-network/sdui-page-loader-contracts.md` (lines 16–30, 122–163): 191 Page Loader (PL) endpoints across 8 gateways using the Nebula SDUI engine (`layout`, normalized `dataStore`, `pageMetadata`, `paintBeforeLoad` shimmer lifecycle, `BOLT_WIDGET`, `PACKAGE_CARD_WIDGET`, `REQUEST_STATE_WIDGET`).
   - `catalogue-and-taxonomy/taxonomy-hierarchy.md` (lines 6–56, 91–148): 4-tier service taxonomy (Tier 1 L1 Category, Tier 2 L2 Discovery/QnA, Tier 3 L3 Package SKU, Tier 4 L4 Variants & Add-Ons) with boolean flow control flags (`isEnableFastBookingFlow`, `isTwoClickBookingEnabled`, `isSinglePageQnAEnabled`, `isProviderPreferenceEnabled`, `mIsLuminosityEnabled`).
   - `micro-frontends-and-bundles/orion-micro-frontend-engine.md` (lines 6–35, 43–61, 117–124, 126–150): Orion dynamic micro-frontend runtime with `__loadBundleAsync`, `libbspatch.so` BSDIFF40 delta patch reconstruction, and `MicroFrontendEventBus` decoupled inter-bundle communication.

2. **Existing Implementation Codebase**:
   - `apps/provider/lib/outbox.ts` (lines 26–48, 69–75, 238–296, 349–516): Outbox implementation using `idb-keyval` for `outbox:entry:<id>`, `outbox:index`, `outbox:photo:<id>`, and dead-letter store (`outbox:dead:entry:<id>`, `outbox:dead:index`, `outbox:dead:photo:<id>`). Contains pure `classifyReply` and `backoffDelay`.
   - `apps/provider/lib/native/geolocation.ts` (lines 52–110, 116–180): High-accuracy native Geolocation bridge using `@capacitor/geolocation` with Great-Circle Haversine formula ($R = 6,371,000\text{ m}$) and dynamic threshold expansion up to 150m. **Observed blocker**: `isArrivalPermitted` returns `false` when distance exceeds threshold, which can block provider doorstep arrival.
   - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 639–732, 734–750): Live status update flow calls `fetch(/api/jobs/${id}/status)` with `timeoutSignal(15000)`. When network error occurs, queues `status` entry. However, cash confirmation `confirmCash()` directly posts to `/api/cash-confirm` without `client_event_id` and does not queue offline.
   - `apps/provider/app/api/jobs/[id]/status/route.ts` (lines 11–22, 63–80): Validates status transition, rate-limits start code attempts via Redis/memory fallback, and calls `applyProviderJobEvent(admin, {...})`.
   - `apps/provider/app/api/jobs/[id]/complete/route.ts` (lines 16–20, 74–128): Multipart form parsing uploads photo to Supabase storage bucket `completion-photos` and transitions status to `completed` in the same request. **Observed**: Photo upload is not decoupled into `POST /api/jobs/[id]/photo`.
   - `supabase/migrations/20261102090000_provider_job_event_reservation.sql` (lines 24–150): Defines PostgreSQL RPC `apply_provider_job_event` with row lock `FOR UPDATE`, atomic event reservation `INSERT INTO provider_job_events ... ON CONFLICT DO NOTHING RETURNING`, start-code verification, and status mutation. **Observed**: Lines 103–105 check `if v_booking.status::text = p_status then return duplicate: true`, but if the booking has already *passed* the target status (e.g. server is `arrived`, incoming replay is `on_the_way`), it falls through to transition validation and raises `invalid_status_transition`.
   - `packages/db/src/middleware.ts` (lines 96–119): In `updateSupabaseSession`, if `db.auth.getUser()` throws or fails due to network outage, `user` is null, and the middleware unconditionally issues a 307 redirect to `/login`, evicting the provider session on network timeouts.
   - `apps/provider/public/sw.js` (lines 16–74): Currently only precaches `/offline`. All document navigations are network-only falling back to `/offline` on throw. No 4s navigation timeout, no `x-ua-cached` header, and no job detail snapshot caching.

3. **Test Infrastructure & Verification Landscape**:
   - `TEST_INFRA.md` & `TEST_READY.md`: Documents existing 4-tier opaque-box test suite located at `tests/e2e-provider-apk/` (48 tests covering F01–F17).
   - Execution command `node tests/e2e-provider-apk/run-all.mjs`: Verified exit code 0, 48/48 tests passing in ~30ms.
   - `vitest.config.mts`: Root Vitest configuration running with `testTimeout: 30000`. Verified `apps/provider/lib/outbox.test.ts` (25 passing), `job-complete-parity.test.ts` (4 passing), and `job-detail.test.tsx` (9 passing).
   - `e2e/tests/provider.e2e.spec.ts`: Existing Playwright E2E test runs an online happy path (`online` -> `accept offer` -> `on_the_way` swipe -> enter start code -> `completed` with photo).

---

## 2. Features Discovered

| # | Category | Feature | Description | Inputs | Outputs | Error Behavior | Discovered Via |
|---|----------|---------|-------------|--------|---------|----------------|----------------|
| 1 | Outbox | Persistent `client_event_id` Generation & Reuse | Client generates UUIDv4 `client_event_id` prior to initial live attempt and reuses the exact same identifier when queuing offline to guarantee idempotent re-delivery. | `booking_id`, `status`, `start_code`, `cancellation_reason` | `StatusEntry`, `CompleteEntry` with immutable `id: UUID` | `OutboxUnavailableError` if IndexedDB quota exceeded or storage unavailable | `ORIGINAL_REQUEST.md` R1; `apps/provider/lib/outbox.ts` |
| 2 | Outbox | Strict Replay Response Classifier | Response classifier categorizes server response into `applied`, `duplicate`, `retry`, `auth`, or `needs_attention`. | HTTP status code, response body, `retryAfterMs`, `serverStatus`, `targetStatus` | `SendResult` enum | Network/408/429/5xx: retry with backoff; 401: pause queue; 400 invalid start code: dead letter | `ORIGINAL_REQUEST.md` R1; `outbox.ts:classifyReply` |
| 3 | Outbox | Jittered Exponential Backoff | Backoff calculation doubling from 5s up to 5min with +/- 20% randomized jitter. | `attempts: number`, `random: () => number` | Delay in milliseconds ($1000\text{ms} \le \text{delay} \le 360000\text{ms}$) | Falls back to min 1000ms | `ORIGINAL_REQUEST.md` R1; `outbox.ts:backoffDelay` |
| 4 | Outbox | Per-Booking FIFO Serialization & Chain Halting | Outbox queues events strictly per booking; a retryable failure halts subsequent events for that booking while allowing other bookings to advance. | `OutboxStore`, queue index | `ReplayReport` (`applied`, `needsAttention`, `authRequired`, `halted`, `retryAt`) | Halts processing on first failure for that `booking_id` | `ORIGINAL_REQUEST.md` R1; `outbox.ts:replay` |
| 5 | Database | Atomic Event Reservation & State Transition | Supabase RPC `apply_provider_job_event` acquires row lock, executes `INSERT INTO provider_job_events ... ON CONFLICT DO NOTHING RETURNING`, checks status, verifies start code, and commits update. | `p_booking_id`, `p_provider_id`, `p_status`, `p_client_event_id`, `p_occurred_at`, `p_start_code` | `jsonb { booking, duplicate: boolean }` | Raises `booking_not_found` (404), `forbidden` (403), `client_event_scope_mismatch` (409), `invalid_status_transition` (400), `too_many_attempts` (429) | `supabase/migrations/20261102090000_provider_job_event_reservation.sql` |
| 6 | Outbox Storage | Per-Entry IndexedDB Isolation & Photo Separation | Each queue item stored under `outbox:entry:<id>`, index under `outbox:index`, and photo Blobs under distinct key `outbox:photo:<id>`. | `OutboxEntry`, `Blob` | Persisted key-value records in IndexedDB | Throws `OutboxUnavailableError` without partial writes | `ORIGINAL_REQUEST.md` R1; `outbox.ts:enqueue` |
| 7 | Network | Centralized Network Client (`lib/net.ts`) | Unified HTTP utility with explicit deadlines (10s reads, 15s writes, size-scaled uploads), jittered retry, and typed outcomes. | `url`, `method`, `body`, `headers`, `timeoutMs` | Result: `ok \| offline \| timeout \| auth \| conflict \| server` | Maps network drop to `offline`, deadline to `timeout`, 401 to `auth` | `ORIGINAL_REQUEST.md` R2 |
| 8 | Network | Tri-State Connectivity Derivation | Merges `@capacitor/network`, `navigator.onLine`, and lightweight `HEAD /api/health` RTT probes. | Network status change events, health RTT | State: `'online' \| 'weak' \| 'offline'` | Banner displays amber warning on weak, red on offline | `ORIGINAL_REQUEST.md` R2; `TEST_INFRA.md` |
| 9 | Idempotency | Idempotent Offer Acceptance & Locking | Accepts job offer with client idempotency key, server locking with 10s grace, suppressing `/expire` while accept in-flight. | `offer_id`, `idempotency_key`, `accept: boolean` | HTTP 200 `{ result: 'accepted' }` | If offer won by provider, returns success; if expired/taken, returns conflict | `ORIGINAL_REQUEST.md` R2; `offer-card.tsx` |
| 10 | Idempotency | Queued Cash Confirmation | Confirms cash collection with persistent idempotency key; queues in outbox upon connection failure. | `booking_id`, `idempotency_key`, `amount_pence` | Confirmation record `{ confirmed_at, status }` | Retains in outbox until acknowledged by server | `ORIGINAL_REQUEST.md` R2; `job-detail-client.tsx:confirmCash` |
| 11 | Realtime | Disconnect / Reconnect Realtime Resync | Supabase/Firestore realtime channels auto-reconnect, trigger full sync fetch, and poll fallback every 30s when disconnected. | WebSocket connection events, 30s interval | Fresh booking & message state | Stale incoming events older than local pending outbox entries discarded | `ORIGINAL_REQUEST.md` R2; `TEST_INFRA.md` |
| 12 | Service Worker | 4-Second Navigation Timeout & Stale-While-Revalidate | Service Worker intercepts document requests (`/`, `/jobs/[id]`, `/schedule`, `/offers/[id]`), races network with 4s timeout, serves cache with `x-ua-cached` header. | Navigation `Request` | `Response` (fresh HTML or cached HTML + header) | Serves `/offline` fallback page if cache empty | `ORIGINAL_REQUEST.md` R3; `apps/provider/public/sw.js` |
| 13 | Service Worker | Build Chunk Retention & Cache-First | Static chunks (`/_next/static/`) cached cache-first with 7-day retention across SW updates. | Cache keys, asset URLs | Cached static JS/CSS | Falls back to network fetch on cache miss | `ORIGINAL_REQUEST.md` R3; `sw.js` |
| 14 | Privacy | Sensitive Customer Data Purge | Local cache stores customer address/phone only for active/upcoming bookings, purged 24h post-completion and wiped on sign-out. | Booking completion timestamp, `auth.onAuthStateChange` | Storage eviction event | Prevents leaking customer PII on shared devices | `ORIGINAL_REQUEST.md` R3 |
| 15 | Offline UI | Job Detail Local Snapshot Hydration | Local IndexedDB snapshot overlays loaded booking details with pending outbox entries for offline cold start. | `booking_id`, local outbox index | Hydrated job detail view with "Queued" pills | Renders from snapshot without spinning | `ORIGINAL_REQUEST.md` R3 |
| 16 | Auth | Fault-Tolerant Middleware (No-Logout on Timeout) | Next.js middleware and client auth ignore network timeouts/unreachable servers, redirecting only on explicit 401/403. | `db.auth.getUser()` result, error code | Allows request or preserves local session | Prevents logout on tunnel drops | `ORIGINAL_REQUEST.md` R3; `packages/db/src/middleware.ts` |
| 17 | UI / Maps | Graceful Offline Map Degradation | Replaces interactive Google Maps iframes with address text and native deep-links (`geo:`, Google Maps URL) on weak/offline network. | Connectivity state, address coordinates | Text block + native directions CTA | Native app opens external navigation | `ORIGINAL_REQUEST.md` R3; `directions-link.tsx` |
| 18 | Geolocation | Non-Blocking Doorstep Arrival | Arrival swipe proceeds regardless of GPS fix; flags fix confidence as `high`, `low`, or `none`. | Geolocation fix, accuracy, timestamp | Status transition payload + confidence metadata | Arrival never blocked by GPS errors | `ORIGINAL_REQUEST.md` R4; `geolocation.ts` |
| 19 | Geolocation | Foreground En-Route Tracking Service | Android foreground service with persistent notification ("On the way to [area]"), recording distance-filtered points (100m / 60s). | GPS stream, distance filter (100m/60s) | Local point buffer -> batch upload | Stops cleanly on arrival, cancel, or sign-out | `ORIGINAL_REQUEST.md` R4 |
| 20 | Geolocation | Matching Staleness & Idle Heartbeat Gating | Matching algorithms ignore locations > 30 min old; providers without heartbeat for > 2 hours set offline automatically. | `provider_locations.updated_at` | Filtered candidate pool, availability toggle | Prevents dispatching leads to inactive providers | `ORIGINAL_REQUEST.md` R4 |
| 21 | Media | Decoupled Photo Upload & Compression | Status transition (`completed`) committed first; photos compressed (target ≤400KB, 1280px q0.7, 1024px on data-saver) and uploaded asynchronously to `POST /api/jobs/[id]/photo`. | Image Blob/File, `client_event_id` | Compression output -> HTTP 200 upload confirmation | Failed upload retained in IndexedDB outbox | `ORIGINAL_REQUEST.md` R5; `compress-image.ts` |
| 22 | Build / Ops | APK Release URL Guardrail | Android build script asserts `server.url` points to production domain before compiling release APK. | `CAPACITOR_ENV`, `capacitor.config.ts` | Build proceeds or halts with exit code 1 | Release compilation aborted on localhost URL | `ORIGINAL_REQUEST.md` R6; `scripts/build-apk.mjs` |
| 23 | Observability | PII-Scrubbed Sentry Metrics & Admin Confidence View | Sentry telemetry tracks queue age, dead-letter counts, duplicate occurrences, and location confidence, scrubbing PII. | Queue events, error events | Sentry transactions, admin dashboard metric | Alerts on surge of unconfident location arrivals | `ORIGINAL_REQUEST.md` R6 |

---

## 3. Edge Cases & Boundary Behaviors

| # | Feature | Input / Condition | Observed Behavior & Contract Requirement |
|---|---------|-------------------|------------------------------------------|
| 1 | Outbox Replayer | Lost server response: First attempt commits in DB, but client times out; client re-submits identical `client_event_id`. | Server detects existing `client_event_id` in `provider_job_events`, performs zero state mutation, and returns `{ ...booking, duplicate: true }` with HTTP 200. Client replayer marks outbox entry applied and evicts it from queue. |
| 2 | Outbox Replayer | Server booking has already progressed past replayed status (e.g. client replays `on_the_way` after phone was offline, but booking is now `arrived` or `in_progress`). | Client classifier evaluates `isAtOrPastStatus(serverStatus, targetStatus) === true`, treats entry as applied, and evicts from queue without alerting or dead-lettering. Server RPC must return `duplicate: true`. |
| 3 | Outbox Replayer | Incorrect 4-digit start code entered while offline, replayed upon reconnection. | Server raises `invalid_start_code` (HTTP 400). Replayer classifies as `needs_attention`, moves entry to `outbox:dead:entry:<id>`, holds all subsequent completion events for that booking, and displays inline UI for the provider to re-enter code. |
| 4 | Outbox Replayer | HTTP 401 Unauthorized encountered during replay due to expired JWT session. | Replayer immediately pauses entire outbox queue across all bookings. Calls `supabase.auth.refreshSession()`. If refresh succeeds, resumes queue. If refresh fails, surfaces sign-in prompt without deleting any pending entries. |
| 5 | Storage | Device flash storage exhaustion (`QuotaExceededError`) or private browsing restriction. | `OutboxStore.set()` catches error, purges incomplete keys, and throws `OutboxUnavailableError`. Client UI displays: "Can't save offline on this device" instead of misleading the technician that the action was recorded. |
| 6 | Geolocation | Provider inside concrete basement or parking garage with zero GPS satellite visibility (`null` fix or permission denied). | `getBestPosition()` immediately returns cached/last-known location or `null` within 20s. Doorstep arrival swipe proceeds with `confidence: 'none'`. Arrival event enqueues with timestamp and fix metadata; provider is never blocked. |
| 7 | Geolocation | Heavy urban multipath drift: provider is 135m from customer entrance, GPS accuracy is +/- 42m. | `calculateArrivalThreshold(42)` dynamically expands arrival threshold to 150m (standard 100m + linear expansion). Arrival evaluates to valid, triggering tactile success haptics and opening OTP start drawer. |
| 8 | Media Upload | Completion photo captured under low bandwidth or data-saver profile. | Image compression pipeline scales image to 1024px width, JPEG quality 0.7, producing buffer $\le 400\text{KB}$. If network drops during upload, Blob remains safely persisted under `outbox:photo:<id>` while job metadata is already marked `completed`. |
| 9 | Auth Middleware | Provider experiences packet loss or cellular flapping while navigating sub-screens; `getUser()` request times out. | Middleware catches timeout, suppresses 307 redirect to `/login`, and serves the requested route from service worker cache with `x-ua-cached` header. Session remains intact. |
| 10 | Offer Acceptance | Offer accept request submitted concurrently with expiration timer hitting zero. | Client suppresses `/expire` call while accept is in flight. Server locks offer row for update with 10s grace period; if won, commits partner assignment and returns HTTP 200. |

---

## 4. Logic Chain

1. **Premise 1 (Mission Realities)**: Field technicians operating in UK urban centers and rural environments routinely encounter cellular blackspots, high-rise GPS multipath drift, and sudden process evictions by Android low-memory killer (LMK).
2. **Premise 2 (Zero Data Loss Mandate)**: Under Requirement R1, any write action (status swipe, OTP verification, photo submission, cash confirmation) taken by a provider must reach the server exactly once. Dropping an event due to a lost HTTP response or transient 5xx is catastrophic.
3. **Observation Linkage**:
   - Examination of `apps/provider/lib/outbox.ts` revealed an initial outbox structure (`idb-keyval`, `StatusEntry`, `CompleteEntry`), but cash confirmation, offer acceptance, availability toggles, and chat messages are not routed through idempotent keys or the outbox queue (`job-detail-client.tsx:738`).
   - Examination of `supabase/migrations/20261102090000_provider_job_event_reservation.sql` demonstrated that while atomic reservation exists, line 103 only checks exact status equality (`v_booking.status::text = p_status`), returning an error if the booking has already moved past the target status.
   - Examination of `apps/provider/public/sw.js` showed that document caching is completely absent (only `/offline` is precached), failing Requirement R3 which mandates a 4s network-first navigation cache with `x-ua-cached` headers.
   - Examination of `packages/db/src/middleware.ts:101` revealed that any failed `getUser()` call triggers an immediate redirect to `/login`, directly causing unwanted session logouts during tunnel or connectivity drops.
4. **Deductive Conclusion**:
   - Hardening the APK requires executing the 8 PR sequence defined in Requirement R7.
   - The test infrastructure requires urgent expansion: the existing 48 tests in `tests/e2e-provider-apk/` verify baseline Capacitor bridges, but entirely lack flaky/reconnecting network simulations, 2G throttling profiles, concurrent duplicate RPC database tests, and service worker offline verification.

---

## 5. Test Suite & Verification Landscape Analysis

### 5.1 Existing Test Assets
- **Opaque-Box E2E APK Runner**: `tests/e2e-provider-apk/run-all.mjs` (48 tests across Tiers 1–4, passing in 30ms).
- **Unit & Component Tests**:
  - `apps/provider/lib/outbox.test.ts` (25 tests): Exercises replay FIFO, backoff delay, classifier table, and dead-letter requeue.
  - `apps/provider/lib/job-detail.test.tsx` (9 tests): Tests job screen UI, optimistic status updates, and chat skeleton.
  - `apps/provider/lib/job-complete-parity.test.ts` (4 tests): Tests completion notes and photo parity.
  - `apps/provider/lib/native/adversarial-stress.test.ts`: Stress tests native bridges.
  - `packages/native/src/push-lifecycle.adversarial.test.ts`: Push lifecycle stress tests.
- **Playwright E2E**: `e2e/tests/provider.e2e.spec.ts` (online happy path only).

### 5.2 Critical Gaps in Test Harness
1. **Flaky & Reconnecting Network Simulation**:
   - Zero tests currently execute the acceptance criterion: "0 lost events across 50 simulated flaky/offline/reconnecting network test runs".
   - Need a dedicated test runner harness that loops 50 times with random network drops, latency spikes, and mid-stream disconnects.
2. **2G Throttling & Offline Playwright Profile**:
   - `e2e/playwright.config.ts` has no network throttling presets.
   - Missing Playwright tests with Chrome DevTools Protocol (CDP) network emulation:
     - 2G Profile: Download 250 kbps, Upload 250 kbps, Latency 1500ms RTT.
     - Offline Profile: Network disconnected during swipe -> reconnect -> assert server receives event.
3. **Database Concurrency & Race Tests**:
   - Missing automated concurrency tests executing `Promise.all()` with identical `client_event_id` against PostgreSQL `apply_provider_job_event` to verify exact row count invariant ($N=1$).
4. **Service Worker Navigation & Cache Verification**:
   - No tests asserting that `/jobs/[id]`, `/schedule`, and `/offers/[id]` render offline with `x-ua-cached` header and "Saved copy" banner on cold start.
5. **Geolocation Non-Blocking Verification**:
   - No automated test asserting that doorstep arrival succeeds when `navigator.geolocation` returns null or throws permission denied.

---

## 6. Caveats

- **Capacitor Android Native Plugins**: Full validation of the Android foreground tracking service notification and native background location restrictions requires compilation via Android SDK 34 / AGP 8.2.1 on an Android device or emulator; web-based jsdom tests evaluate the TypeScript bridge contracts and mocks.
- **Supabase Local PostgreSQL Instance**: Database concurrency assertions require local Supabase or Dockerized PostgreSQL running migrations through `20261102090000_provider_job_event_reservation.sql`.
- **Read-Only Inspection**: This survey conducted purely non-destructive analysis. No production code or test files were altered.

---

## 7. Conclusion

The architectural blueprints extracted from Urban Company (`com.urbanclap.urbanclap`) provide exact data contracts for the 6-state booking FSM, BPR tracking engine, SDUI Nebula Page Loaders, and Room SQLite persistence. 

To achieve the APK hardening objectives outlined in `ORIGINAL_REQUEST.md`:
1. The 8 PR implementation sequence (P0 Outbox, P1a Net utility, P1b Idempotent actions, P4 Photo decoupling, P2 Service Worker cache, P3 Geolocation never-block & foreground tracking, P3b Matching staleness, P5 APK release guardrails) directly addresses every identified architectural gap.
2. The test infrastructure must be upgraded with automated 50-run network flapping test harnesses, CDP 2G throttling profiles in Playwright, and database concurrency race assertions.

---

## 8. Verification Method

To independently verify all observations and test findings in this report:

1. **Verify Existing E2E APK Bridge Test Suite**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Output*: Exit code 0, 48/48 tests passing across Tiers 1–4.

2. **Verify Outbox Unit & Replay Classifier Tests**:
   ```bash
   npx vitest run apps/provider/lib/outbox.test.ts
   ```
   *Expected Output*: 25/25 passing tests.

3. **Verify Job Screen & Completion Parity Tests**:
   ```bash
   npx vitest run apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/job-detail.test.tsx
   ```
   *Expected Output*: 13/13 passing tests.

4. **Verify Reverse-Engineered Contracts & Blueprints**:
   Inspect the following files:
   - `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md`
   - `docs/reverse-engineering/checkout-and-booking/cart-persistence-sqlite-schema.sql`
   - `docs/reverse-engineering/api-contracts-and-network/api-payload-types.ts`
   - `docs/reverse-engineering/api-contracts-and-network/sdui-page-loader-contracts.md`
   - `docs/reverse-engineering/catalogue-and-taxonomy/taxonomy-hierarchy.md`
   - `docs/reverse-engineering/micro-frontends-and-bundles/orion-micro-frontend-engine.md`

5. **Verify Database Event Reservation Migration**:
   Inspect:
   - `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
