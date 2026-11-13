# Survey Report: Server API, Database Schemas, Supabase Migrations, RPCs, and Concurrency Controls

**Author:** teamwork_explorer_survey_2 (Explorer Subagent)  
**Date:** 2026-11-02T07:25:00Z  
**Project:** Urban Assist Provider APK Hardening  
**Working Directory:** `c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_2\`

---

## 1. Observation

### 1.1 Server Endpoints (`apps/provider/app/api/`)

#### 1.1.1 Job Status Transitions (`apps/provider/app/api/jobs/[id]/status/route.ts`)
- **Route & Method**: `PATCH /api/jobs/[id]/status`
- **Authentication**: `const { data: { user } } = await (await getSupabaseServer()).auth.getUser();` (line 41). Returns `401 unauthorized` if `user` is null.
- **Path Validation**: `isUuid(params.id)` checked; returns `404 booking_not_found` (line 38).
- **Body Schema**: Validated with Zod (lines 11–22):
  ```typescript
  const Schema = z.object({
    status: z.enum(['on_the_way', 'arrived', 'in_progress', 'cancelled']),
    cancellation_reason: z.string().max(200).optional().nullable(),
    start_code: z.string().regex(/^\d{4}$/).optional(),
    client_event_id: z.string().uuid().optional(),
    occurred_at: z.string().datetime({ offset: true }).optional(),
  });
  ```
- **Start Code Guess Rate Limiting**: Lines 59–60:
  ```typescript
  const { success } = await otpPhoneRateLimit().limit(`job-start:${user.id}:${params.id}`);
  if (!success) return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
  ```
- **Atomic Transition Call**: Calls `applyProviderJobEvent(admin, {...})` (line 71), which invokes RPC `public.apply_provider_job_event`.
- **Duplicate Handling**: Lines 81–114:
  - If `duplicate === true`: returns `NextResponse.json({ ...booking, duplicate: true })` and skips `appendBookingStatus` and customer notification insert.
  - If `duplicate === false`: writes Firestore status history via `appendBookingStatus` and inserts customer notification into `notifications` table.
- **Observed Gap**: Does NOT accept or persist geolocation telemetry (coordinates, accuracy, confidence, fix age, source).

#### 1.1.2 Job Completion (`apps/provider/app/api/jobs/[id]/complete/route.ts`)
- **Route & Method**: `POST /api/jobs/[id]/complete` (multipart/form-data)
- **Form Schema**: Lines 16–20:
  ```typescript
  const FormSchema = z.object({
    notes: z.string().trim().min(1).max(2000),
    client_event_id: z.string().uuid().nullish().catch(null),
    occurred_at: z.string().max(64).nullish().catch(null),
  });
  ```
- **Current Flow**:
  - Validates session and checks booking via service-role query (`status !== 'in_progress' && !(eventId && booking.status === 'completed')` -> throws 400).
  - Checks `photo instanceof File`. If present, validates `size <= 10MB` and type (`image/jpeg`, `image/png`, `image/webp`).
  - Uploads photo synchronously to Supabase Storage bucket `completion-photos` at deterministic path `${bookingId}/${eventId ?? crypto.randomUUID()}.${extension}` (lines 100–111).
  - Calls `applyProviderJobEvent(admin, { ..., status: 'completed', completionReport: JSON.stringify({ notes, storage_path }) })` (lines 113–120).
  - If `duplicate === true`: removes freshly uploaded photo from storage (lines 125–127) and returns `{ ...completed, duplicate: true }`.
- **Observed Gap**: Status completion is tightly coupled to photo upload in a single request. If photo compression or network upload stalls, the completion transition cannot commit.

#### 1.1.3 Dedicated Photo Upload Endpoint (`/api/jobs/[id]/photo`)
- **Observed File**: Does NOT exist (`find_by_name` returned 0 results for `*photo*` in `apps/provider/app/api`).
- **Required Specification (R5)**: Dedicated idempotent endpoint `POST /api/jobs/[id]/photo` accepting `client_event_id` and multipart image file, saving to `completion-photos` bucket, returning `{ ok: true, storage_path, duplicate: boolean }`.

#### 1.1.4 Offer Acceptance and Expiration (`apps/provider/app/api/offers/[id]/...`)
- **`PATCH /api/offers/[id]`** (`apps/provider/app/api/offers/[id]/route.ts`):
  - Validates `user`, rate limits via `offerRespondRateLimit().limit(user.id)` (429).
  - Body: `{ accept: boolean, decline_reason?: string }`.
  - Calls `respondToOffer` in `packages/domain/src/matching/services/matching-engine.ts`.
  - In `respondToOffer` (lines 416–418): acquires Redis lock `lock:offer:${offerId}` (TTL 5s).
  - Line 429: `if (offer.status !== 'pending') throw new Error('offer_no_longer_pending');`.
  - Line 464: on accept, calls Postgres RPC `claim_booking_for_provider(p_booking_id, p_provider_id)`.
  - **Observed Gap**: If the provider previously accepted an offer and the response was dropped by the network, replaying `PATCH /api/offers/[id] { accept: true }` hits line 429 where `offer.status === 'accepted'`, throwing `offer_no_longer_pending` (HTTP 400), rather than returning success `{ result: 'accepted', bookingId }` for an already-won offer.
- **`POST /api/offers/[id]/expire`** (`apps/provider/app/api/offers/[id]/expire/route.ts`):
  - Checks `offer.provider_id === user.id`. Calls `expireOfferIfStale(admin, id)`.
  - In `expireOfferIfStale` (`matching-engine.ts:587`): `if (new Date(offer.responds_by) > new Date()) return { changed: false };`.
  - **Observed Gap**: No 10-second grace window on stale offers; if a client or background task triggers `/expire` while an accept request is in flight, the offer is expired immediately. Client does not currently suppress `/expire` calls while accept is in flight.

#### 1.1.5 Cash Collection and Confirmation (`apps/provider/app/api/cash-confirm/route.ts`)
- **Route & Method**: `POST /api/cash-confirm`
- **Body**: `{ booking_id: string }`
- **Domain Service**: Calls `confirmCashPayment` (`packages/domain/src/bookings/services/booking-service.ts:547–579`).
  - Queries `payments` table for `booking_id`.
  - Validates `userId === customer_id || userId === provider_id` and `payment.method === 'cash'`.
  - Updates `payments` table: `{ status: 'succeeded', cash_collected_at: new Date().toISOString() }` using service role.
  - Emits telemetry `track(admin, userId, { type: 'cash.collected', payload: { booking_id } })`.
- **Observed Gap**: Does NOT accept `client_event_id` or enforce idempotency keys. Replayed requests re-execute updates, touch `cash_collected_at`, and re-emit analytics events.

#### 1.1.6 Location & Batch Endpoints
- **`POST /api/location`** (`apps/provider/app/api/location/route.ts`):
  - Body: `{ lat: number, lng: number }`.
  - Rate limit: `lookupRateLimit().limit(user.id)`.
  - Upserts into `provider_location`: `{ provider_id: user.id, lat, lng, updated_at: now() }`.
  - Writes Redis cache: `providerLocKey(user.id)` with TTL 300s (5 minutes).
  - **Observed Gap**: Client in `apps/provider/lib/native/geolocation.ts:postLocationTelemetry` sends `{ lat, lng, latitude, longitude, accuracy, timestamp, heading, speed }`, but `route.ts` strips everything except `lat` and `lng`.
- **Batch Location Endpoint (`/api/provider/location/batch` or `/api/location/batch`)**:
  - Does NOT exist (`find_by_name` returned 0 results).
  - Required Specification (R4): Batch endpoint to ingest distance-filtered buffered points (100m / 60s) collected during `on_the_way` status.

#### 1.1.7 Health Check Endpoint (`/api/health`)
- **Observed File**: Does NOT exist (`grep_search` and `find_by_name` returned 0 results across repository).
- **Required Specification (R2)**: Lightweight `HEAD /api/health` endpoint returning 200 with minimal payload for RTT measurement and network reachability probing.

#### 1.1.8 Chat, Availability, and Reviews
- **Chat (`apps/provider/app/api/messages/route.ts`)**:
  - `POST /api/messages` validates `{ booking_id: uuid, content: string }`.
  - Rate limited via `writeRateLimit('messages')`. Calls `sendBookingMessage`.
  - Observed Gap: No idempotency key support.
- **Availability (`apps/provider/app/api/online/route.ts`)**:
  - `POST /api/online` accepts `{ online: boolean }`. Updates `profiles`: `{ is_online: online, last_seen_at: now() }`.
  - Schedule windows (`availability_slots`, `time_off`) in `apps/provider/app/(app)/schedule/schedule-client.tsx:155, 184` write directly to Supabase via browser client `sb.from('availability_slots').insert(...)` and `sb.from('time_off').insert(...)`.
- **Reviews (`apps/provider/app/api/reviews/route.ts`)**:
  - `POST /api/reviews` validates `{ booking_id, rating, comment }`. Calls `submitReview`.
  - Line 37: maps `review_already_submitted` error to HTTP 409 instead of returning `{ ok: true, duplicate: true }`.

---

### 1.2 Database Schema & Supabase Migrations (`supabase/migrations/`)

#### 1.2.1 Migration Inventory & Status
- **Total Migrations**: 134 SQL migration files in `supabase/migrations/`.
- **133 Applied Migrations**: Committed on `main` branch from `0001_schema.sql` through `20261030120000_catalogue_variants_addons.sql`.
- **New Migration**: `20261102090000_provider_job_event_reservation.sql` (untracked file in working tree, created for Phase 0).
- **Standing Constraint**: Never modify applied migrations. All subsequent schema changes must be added as new migration files with higher timestamps.

#### 1.2.2 Key Table Schemas

| Table | Migration File | Columns Observed | Observed Gaps |
|---|---|---|---|
| `public.provider_job_events` | `20260909020000_provider_job_events.sql` | `client_event_id uuid primary key`, `booking_id uuid not null references public.bookings(id) on delete cascade`, `provider_id uuid not null references public.profiles(id) on delete cascade`, `status text not null`, `occurred_at timestamptz not null`, `received_at timestamptz not null default now()` | Missing location columns: `accuracy`, `confidence`, `source`, `lat`, `lng`. |
| `public.provider_location` | `0001_schema.sql:118` (singular name!) | `provider_id uuid primary key references profiles(id) on delete cascade`, `lat double precision not null`, `lng double precision not null`, `updated_at timestamptz not null default now()` | Missing `accuracy`, `confidence`, `source`, `recorded_at`. No historical / batch tracking table. |
| `public.bookings` | `0001_schema.sql` + subsequent | `id uuid primary key`, `customer_id uuid`, `provider_id uuid`, `category_id uuid`, `status public.booking_status`, `scheduled_at`, `arrived_at`, `started_at`, `completed_at`, `cancelled_at`, `cancellation_reason text`, `completion_report text`, `start_code text`, `total_pence integer`, etc. | Table has RLS; INSERT/UPDATE/DELETE revoked from anon and authenticated. |
| `public.booking_offers` | `0001_schema.sql` + subsequent (name is `booking_offers`, not `offers`!) | `id uuid primary key`, `booking_id uuid references bookings(id)`, `provider_id uuid references profiles(id)`, `rank integer`, `status text`, `responds_by timestamptz`, `responded_at timestamptz`, `decline_reason text`, `resolved_by_system boolean` | RLS enabled; all DML revoked from anon/authenticated (202608080007). |
| `public.booking_start_codes` | `0019_edge_function_workflows.sql:10` | `booking_id uuid primary key references bookings(id)`, `code text not null`, `expires_at timestamptz not null`, `attempt_count integer not null default 0`, `max_attempts integer not null default 5`, `last_attempt_at timestamptz`, `consumed_at timestamptz` | None. Start code trigger in `202608040001` populates on assignment. |
| `public.payments` | `0001_schema.sql` + subsequent | `id uuid primary key`, `booking_id uuid references bookings(id)`, `amount_pence integer`, `method text`, `status text`, `cash_collected_at timestamptz` | Lacks idempotency key column. |
| `public.profiles` | `0001_schema.sql` + subsequent | Column-granted table. `email` excluded from authenticated SELECT; sensitive columns isolated in `provider_sensitive_details` (202608170001). | Avoid `SELECT *` in client/server code. |

#### 1.2.3 RPC Definitions

1. **`public.apply_provider_job_event`** (`supabase/migrations/20261102090000_provider_job_event_reservation.sql`):
   - Signature: `(p_booking_id uuid, p_provider_id uuid, p_status text, p_client_event_id uuid, p_occurred_at timestamptz, p_cancellation_reason text, p_start_code text, p_completion_report text) RETURNS jsonb`
   - Language: `plpgsql security definer set search_path = ''`
   - Behavior:
     - Locks booking row first: `SELECT * INTO v_booking FROM public.bookings b WHERE b.id = p_booking_id FOR UPDATE;`
     - Inserts into `provider_job_events` with `ON CONFLICT (client_event_id) DO NOTHING RETURNING client_event_id INTO v_claimed;`
     - If `v_claimed IS NULL`: checks `v_claim.booking_id = p_booking_id` and `v_claim.provider_id = p_provider_id`. If scope mismatch, raises `client_event_scope_mismatch`. If match, returns `{ booking: to_jsonb(v_booking), duplicate: true }`.
     - If `v_booking.status::text = p_status`: returns `{ booking: to_jsonb(v_booking), duplicate: true }`.
     - Validates transition using constant JSON map `v_transitions`:
       - `assigned` -> `['on_the_way', 'cancelled']`
       - `on_the_way` -> `['arrived', 'cancelled']`
       - `arrived` -> `['in_progress', 'cancelled']`
       - `in_progress` -> `['completed']`
     - If `p_status = 'in_progress'`: validates `p_start_code ~ '^\d{4}$'` and calls `public.verify_booking_start_code(p_booking_id, p_provider_id, p_start_code)`. Raises exception on verification failure (rolling back transaction).
     - Updates `public.bookings` (status, arrived_at, started_at, completed_at, cancelled_at, cancellation_reason, completion_report).
     - Returns `{ booking: to_jsonb(v_booking), duplicate: false }`.
   - Access Control: Revoked from `public, anon, authenticated`; granted to `service_role`.

2. **`public.claim_booking_for_provider`** (`supabase/migrations/202608080003_duration_aware_overlap.sql:292–337`):
   - Signature: `(p_booking_id uuid, p_provider_id uuid) RETURNS TABLE(id uuid, customer_id uuid, provider_id uuid, status public.booking_status)`
   - Behavior:
     - Row locks booking: `SELECT scheduled_at, ends_at FROM bookings WHERE id = p_booking_id AND provider_id IS NULL AND status IN ('pending_match', 'unmatched') FOR UPDATE;`
     - Acquires advisory lock: `pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_provider_id::text, 0));`
     - Checks interval collision: `public.provider_has_conflicting_booking(...)`. Raises `provider_schedule_conflict` if overlap detected.
     - Updates booking: `provider_id = p_provider_id, status = 'assigned', matched_at = now()`.

3. **`public.verify_booking_start_code`** (`supabase/migrations/0019_edge_function_workflows.sql:101–164`):
   - Reads `booking_start_codes` with row lock `FOR UPDATE`.
   - Checks: regex `^\d{4}$`, assigned provider match, booking state = `'arrived'`, not consumed, not expired, `attempt_count < max_attempts`.
   - Increments `attempt_count`, updates `last_attempt_at`, sets `consumed_at = now()` if code matches.
   - Returns `'verified'` on match, `'invalid_start_code'` on mismatch.

#### 1.2.4 Role Grants & `seed.sql` Conventions
- In `supabase/seed.sql`:
  - Lines 11–35 establish the local grant baseline (`grant select, insert, update, delete on all tables ... to authenticated; grant all ... to service_role;`).
  - Lines 37–140 explicitly revoke privileges from `anon` and `authenticated` and restore table-specific lockdowns matching migrations.
  - Standing Constraints:
    1. Every new table or function must mirror its access rules in `seed.sql`.
    2. Revocations must explicitly name `public, anon, authenticated` (because hosted Supabase default ACLs auto-grant anon/authenticated on new functions/tables).
    3. Never use `SELECT *` on column-granted tables (`profiles`, `bookings`, `chef_bookings`).

---

### 1.3 Concurrency & Idempotency Controls

#### 1.3.1 Outbox & Event Reservation
- Client Outbox (`apps/provider/lib/outbox.ts`):
  - Storage: Independent IndexedDB keys via `idb-keyval` (`outbox:entry:<id>` for JSON payload, `outbox:photo:<id>` for image Blobs, `outbox:index` for ordered metadata index).
  - Client Event ID: Generated up-front via `crypto.randomUUID()` (`newEventId()`).
  - Response Classifier (`classifyReply` in lines 266–296):
    - 2xx / `duplicate: true`: returns `'applied'` / `'duplicate'`, removes entry from IDB.
    - 401: returns `{ kind: 'auth' }`, pauses queue, triggers `refreshSession()`.
    - 408, 429, 5xx, or network failure: returns `{ kind: 'retry', error, retryAfterMs }` with jittered exponential backoff (`backoffDelay`: 5s, 10s, 20s... max 5 min +/- 20%).
    - 400 `invalid_status_transition`: re-checks `readBookingStatus(bookingId)`. If server is already at or past target status, treats as `'applied'`.
    - 400 `invalid_start_code`: moves entry to dead-letter store (`outbox:dead:...`), blocks subsequent events for that booking, alerts provider to re-enter start code.

#### 1.3.2 Offer Locking & Race Conditions
- In `packages/domain/src/matching/services/matching-engine.ts`:
  - `respondToOffer` acquires Redis lock `lock:offer:${offerId}` with 5-second TTL.
  - If lock fails, throws `offer_locked`.
  - Stale check: Line 435 checks `if (!accept && new Date(offer.responds_by) < new Date())`.
  - Expiration service (`expireOfferIfStale`): checks `new Date(offer.responds_by) > new Date()`, immediately flips status to `'expired'`.
  - Observed Gaps:
    - No 10s grace period on stale offers when accept is racing expiry.
    - No idempotency check on accept: if already won by this provider, line 429 throws `offer_no_longer_pending` instead of returning `{ result: 'accepted', bookingId }`.
    - Client does not suppress `/expire` calls while accept request is in flight.

#### 1.3.3 Provider Location Staleness
- In `packages/domain/src/matching/services/matching-engine.ts`:
  - `locationMap()` (lines 84–103): queries `provider_location` table for `lat, lng` without checking `updated_at`.
  - `onlineSet()` (lines 61–82): queries `profiles` for `is_online` without checking `last_seen_at`.
  - Observed Gaps:
    - Missing 30-minute cutoff: locations older than 30 minutes must be ignored for distance ranking (falling back to default distance).
    - Missing 2-hour offline threshold: providers with `is_online = true` whose `last_seen_at` is older than 2 hours must be automatically marked offline.

---

### 1.4 Auth Middleware & Token Refresh

#### 1.4.1 Next.js 16 Proxy Middleware (`apps/provider/proxy.ts`)
- Imports `updateSupabaseSession` from `@urban-assist/db/middleware` (`packages/db/src/middleware.ts`).
- Public paths: `['/login', '/offline', '/robots.txt', '/manifest.webmanifest']`.
- Config matcher: `['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']`.

#### 1.4.2 Middleware Session Handling (`packages/db/src/middleware.ts`)
- In `updateSupabaseSession`:
  ```typescript
  const {
    data: { user },
    error: userError,
  } = await db.auth.getUser();

  if (!user && options.isProtectedRoute) {
    // ... redirects to /login with requestedPath
  }
  ```
- **Critical Vulnerability**: When the provider is offline or on a flapping connection, `db.auth.getUser()` fails to reach the Supabase GoTrue endpoint, resulting in `user === null`. The middleware treats this network failure as an unauthenticated session and executes a 307 redirect to `/login`!
- **Required Constraint (R3)**: Middleware must differentiate network/timeout errors from definitive 401/403 auth rejections (e.g. invalid refresh token or `user_banned`), redirecting only on definitive auth failures.

#### 1.4.3 Client-Side Token Refresh
- In `apps/provider/components/outbox-replayer.tsx`:
  - Line 111: `refreshSession()` calls `getSupabaseBrowser().auth.refreshSession()`.
  - On 401 response from outbox endpoint, triggers one refresh pass before pausing the queue.
  - When offline, network failures during token refresh must not trigger `signOut()`.

---

## 2. Logic Chain

```
[Observation 1: apply_provider_job_event RPC in 20261102090000]
      │
      ▼ (Step 1)
Atomic reservation (ON CONFLICT DO NOTHING RETURNING client_event_id) guarantees that duplicate
replays cannot advance state twice or corrupt status timestamps.
      │
      ▼ (Step 2)
[Observation 2: jobs/complete/route.ts bundles photo upload before RPC]
If network flaps during photo upload, the job status transition cannot be confirmed even though
the provider physically finished work. Decoupling status transition from photo upload (R5)
guarantees job metadata lands first, with photos uploaded asynchronously.
      │
      ▼ (Step 3)
[Observation 3: matching-engine.ts throws offer_no_longer_pending on accepted offers]
A provider who accepts an offer under flaky network may have their request succeed on server
while the response is dropped. When the client retries, throwing offer_no_longer_pending
causes false-failure UI and potential cascade mismatch. Handling duplicate accept (returning
success when already won by the provider) plus a 10s grace window resolves the race condition.
      │
      ▼ (Step 4)
[Observation 4: provider_location and provider_job_events lack location telemetry columns]
Doorstep arrival geofencing, distance filtering, and foreground en-route tracking require
persisting accuracy, timestamp, source, and confidence metadata. Existing schemas only store
basic lat/lng, and location batch endpoint is absent. A new migration and endpoint are necessary.
      │
      ▼ (Step 5)
[Observation 5: middleware.ts redirects to /login on any getUser() failure]
Network timeouts or offline cold starts cause getUser() to return null with a fetch error.
Redirecting to /login evicts the provider from offline-cached routes. Isolating network
errors from definitive 401/403 rejections is required to preserve offline read capabilities.
```

---

## 3. Caveats

1. **Applied Migrations**: All 133 migrations prior to `20261102090000` are immutable. Any new columns on `provider_job_events` or `provider_location` must be added in a new migration (e.g. `20261102100000_...sql`).
2. **Table Naming Inconsistencies**: The location table is named `provider_location` (singular), and the offers table is `booking_offers` (not `offers`). Any migration or code references must strictly use these existing table identifiers.
3. **Column-Granted Tables**: `public.profiles` has strict column-level grants. Client and server queries must explicitly list required columns and avoid `SELECT *`.
4. **Upstash Redis Shim**: In local test environments without Upstash credentials, `redis()` falls back to an in-memory mock where `acquireLock` returns `true` (skipping lock). Concurrency assertions on Redis locks must account for local mock vs production Redis.

---

## 4. Conclusion

1. **Phase 0 Foundation Ready**: Migration `20261102090000_provider_job_event_reservation.sql`, `seed.sql` grants, and `applyProviderJobEvent` are structurally complete for atomic status updates and start code verification.
2. **Missing Endpoints Identified**:
   - `POST /api/jobs/[id]/photo` (photo decoupling)
   - `POST /api/provider/location/batch` (buffered en-route tracking)
   - `HEAD /api/health` (reachability & RTT measurement)
3. **Critical Idempotency Gaps Identified**:
   - `PATCH /api/offers/[id]`: must return `{ result: 'accepted', bookingId }` on duplicate accept replays when offer is already won by the provider.
   - `POST /api/offers/[id]/expire`: needs 10-second grace period; client must suppress expire calls while accept is in flight.
   - `POST /api/cash-confirm`: must enforce idempotency keys to prevent duplicate analytics and timestamp overwrites.
4. **Location Staleness Gaps Identified**:
   - Matching engine must disregard locations older than 30 minutes in `locationMap()`.
   - Matching engine must disregard providers offline after 2 hours without a heartbeat in `onlineSet()`.
5. **Auth Middleware Offline Hardening Required**:
   - `packages/db/src/middleware.ts` must catch network/fetch errors from `db.auth.getUser()` and allow cached/protected navigation without redirecting to `/login`.

---

## 5. Verification Method

### 5.1 Independent File Inspection
- Inspect `supabase/migrations/20261102090000_provider_job_event_reservation.sql` (lines 60–150) for atomic locking and reservation logic.
- Inspect `apps/provider/app/api/jobs/[id]/status/route.ts` (lines 70–115) for duplicate handling.
- Inspect `apps/provider/app/api/jobs/[id]/complete/route.ts` (lines 98–129) for bundled storage upload.
- Inspect `packages/domain/src/matching/services/matching-engine.ts` (lines 405–520) for offer locking and duplicate accept handling.
- Inspect `packages/db/src/middleware.ts` (lines 96–118) for session redirect on network errors.

### 5.2 Test Commands
- Run database and unit tests for provider job events:
  ```bash
  pnpm --filter @urban-assist/db test src/provider-job-events.db.test.ts
  ```
- Run provider status and completion API route unit tests:
  ```bash
  pnpm --filter @urban-assist/provider test app/api/jobs/[id]/status/route.test.ts
  pnpm --filter @urban-assist/provider test app/api/jobs/[id]/complete/route.test.ts
  ```
- Run matching engine tests:
  ```bash
  pnpm --filter @urban-assist/domain test
  ```

### 5.3 Invalidation Conditions
- Any edit to an applied migration (files timestamped `< 20261102090000`).
- Introduction of `SELECT *` queries targeting `profiles` or `bookings`.
- Omission of service-role grant mirror in `supabase/seed.sql` for new database functions.
