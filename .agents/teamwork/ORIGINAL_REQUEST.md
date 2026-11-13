# Original User Request

## Approved Task Prompt — 2026-11-02T07:04:33Z

Harden the Urban Assist Provider APK (hosted Capacitor 6 shell) so service providers can reliably open jobs, navigate, update booking statuses (arrived/start/complete), attach photos, and collect cash under zero or flapping network conditions, ensuring every action reaches the server exactly once when signal returns and GPS never blocks work.

Integrity mode: development

## Requirements

### R1. Outbox Reliability and Data Loss Prevention (Phase 0)
- The client must generate a persistent `client_event_id` before attempting live requests and reuse that identical identifier when queueing offline, guaranteeing that lost responses replay as duplicates.
- The outbox replayer must implement a strict response classifier:
  - 2xx or duplicate: mark entry complete.
  - Network error, 408, 429, or 5xx: retain entry with jittered exponential backoff and pause subsequent events for that booking.
  - 401: pause queue, refresh session via `supabase.auth.refreshSession`, and retry; if refresh fails, prompt re-login without deleting queued entries.
  - 400 invalid_status_transition: re-read booking state; treat entry as applied if server is already at or past target status, otherwise move to dead-letter store.
  - 400 invalid_start_code: hold subsequent entries and mark as needing attention with provider UI to re-enter start code.
  - Never auto-delete entries; terminal failures move to a dead-letter store with visible provider UI.
- The server must reserve event identifiers atomically (`INSERT INTO provider_job_events ... ON CONFLICT DO NOTHING RETURNING`) within the same transaction/RPC as the status transition, returning an ok duplicate response if the booking has already reached or passed the target status.
- Storage must persist each outbox item independently in IndexedDB (`outbox:<id>`) alongside an index key, storing photo Blobs under distinct keys. The app must call `navigator.storage.persist()` and surface an explicit error if IndexedDB is unavailable.
- Realtime status listeners must ignore incoming events older than pending local outbox entries for that booking.
- Label the offline start code step: "Code will be checked when you're back online".
- Fix copy in `app/offline/page.tsx:16` (remove deleted Retry button reference) and `public/offline.html:145` (photo claim), ensuring Android sync succeeds under `CAPACITOR_ENV=development`.

### R2. Resilient Network Layer and Idempotent Writes (Phase 1)
- All client fetch calls must use a centralized network utility (`lib/net.ts`) with explicit timeouts (10s reads, 15s writes, size-scaled uploads), jittered exponential backoff for idempotent requests, and typed results (`ok | offline | timeout | auth | conflict | server`).
- Connectivity tracking must combine `@capacitor/network`, `navigator.onLine`, and periodic lightweight reachability health checks (`HEAD /api/health` measuring RTT) to derive `online`, `weak`, and `offline` states, updating the UI banner and triggering outbox replays on app resume and network transitions.
- Offer acceptance, cash confirmation, availability updates, chat messages, and reviews must enforce idempotency keys, deduping on the server and handling race conditions (e.g. per-offer locking with 10s grace on stale offers, and returning success when an offer is already won by the provider). Client must suppress `/expire` calls while an accept request is in flight.
- OTP login and KYC/avatar uploads must not be queued offline, relying only on network timeout/retry logic.
- Realtime channels and listeners (Firestore/Supabase) must handle disconnect/reconnect cycles with full resync fetches and fallback polling every 30s when disconnected, mounting the offer listener in `(app)/layout.tsx`. FCM high-priority foreground notifications must trigger offer fetches and carry offer summaries in the payload.

### R3. Offline Read Capabilities in Hosted Shell (Phase 2)
- A Service Worker (`public/sw.js`) must provide network-first caching with a 4s timeout for core document navigations (`/`, `/jobs/[id]`, `/schedule`, `/offers/[id]`), falling back to cached copies with a "Saved copy" timestamp indicator (`x-ua-cached` header) and `/offline` fallback page. Hard navigation must be triggered on failed RSC fetches. Static chunks must be cached cache-first with 7-day retention of prior build chunks across Service Worker updates.
- Sensitive customer data (addresses, phone numbers) must be cached only for active/upcoming bookings, purged 24 hours after completion, and cleared entirely on sign-out. `/api` endpoints must never be cached by the Service Worker.
- The job view must maintain a local IndexedDB snapshot of loaded booking details overlaid with pending outbox changes, allowing seamless offline rendering and cold starts.
- Authentication middleware and client code must not log users out on network timeouts or unreachable servers, redirecting only on definitive 401/403 auth rejections. Client must not call `signOut` on token refresh failures while offline.
- Google Maps iframes must be replaced with address text and native deep-links when offline or on weak/data-saver connections.
- Offline fallback page (`public/offline.html`) must auto-retry with backoff, display "Can't reach Urban Assist", and use a build-variant-specific hardcoded target.

### R4. Fault-Tolerant Geolocation and Foreground En-Route Tracking (Phase 3)
- Position fetching (`lib/native/geolocation.ts`) must return cached/last-known locations immediately before attempting high-accuracy refinement with a 20s timeout, never throwing errors and treating null as unknown rather than a hard failure.
- Doorstep arrival geofencing must never block provider workflow: fixes with poor accuracy or missing coordinates must proceed with `low` or `none` location confidence flags, and manual arrival confirmation must remain available and logged. Geolocation coordinates, accuracy, and fix age must be captured at swipe time and persisted with queued outbox events.
- En-route tracking (`on_the_way` status) must operate as an Android foreground service with a visible persistent notification ("On the way to [area]"), recording distance-filtered points (100m / 60s) buffered locally for batch upload without requiring `ACCESS_BACKGROUND_LOCATION`. Tracking must stop on arrival, cancellation, or sign-out.
- Database schemas must record location accuracy, timestamp, source, and confidence for provider locations and job events, with a batch endpoint for buffered points.
- Matching algorithms must disregard locations older than 30 minutes for distance ranking and automatically set providers offline after 2 hours without a heartbeat.

### R5. Photo Decoupling and Compression (Phase 4)
- Job completion must decouple the metadata status update from photo upload: the complete status event must be sent first to complete the job, while photos compress (target ≤400KB, 1280px JPEG q0.7; 1024px on data-saver) and upload asynchronously via a dedicated idempotent endpoint (`POST /api/jobs/[id]/photo` with `client_event_id`).
- Photo Blobs must remain persisted in IndexedDB with clear UI states (queued, uploading, sent) until confirmed by the server.

### R6. Release Guardrails, Bandwidth Budgets, and Observability (Phase 5)
- Android build scripts must verify production server URLs before generating release APKs, failing release builds if `server.url` does not point to production.
- Client bundles must defer non-critical scripts, lazy-load heavy components (chat, earnings charts, maps), and respect data-saver settings. Add an LHCI run under throttled Slow 4G.
- Sentry telemetry must capture queue age, dead-letter counts, duplicate event occurrences, and location confidence metrics while strictly scrubbing PII. Provide an admin view for count of events with unconfident locations.

### R7. Architectural & Standing Constraints
- Must harden the existing hosted Capacitor shell without building a bundled standalone field app.
- No Background Sync API; no Google Distance Matrix API (use Haversine calculations with "straight line" labels).
- Light theme only.
- Never modify applied migrations; mirror all role grants in `seed.sql`; explicitly name roles in revocation statements; avoid `SELECT *` on column-granted tables.
- Commit strictly using `git commit --only <paths>`.
- Deliver implementation across the defined 8 PRs in sequence:
  1. P0 outbox data-loss fix (+ migration: atomic event reservation)
  2. P1a net.ts + connectivity model + banner states
  3. P1b idempotent accept/expire + queued cash/availability/chat/review + realtime resync + FCM foreground fetch
  4. P4 photo decouple + compression
  5. P2 SW page cache + job snapshot + middleware no-logout + maps degrade
  6. P3 GPS chain + geofence never-block + foreground tracking + location migration
  7. P3b matching staleness
  8. P5 APK release guard, bandwidth, observability

## Acceptance Criteria

### Data Reliability & Outbox
- [ ] 0 lost events across 50 simulated flaky/offline/reconnecting network test runs.
- [ ] Outbox never deletes unconfirmed job status transitions or photos upon receiving 4xx, 5xx, or network drop errors.
- [ ] Concurrent duplicate requests with identical `client_event_id` result in exactly one `provider_job_events` record and one valid state transition.
- [ ] Replayer correctly classifies all HTTP status codes (2xx/duplicate, 408/429/5xx, 401, 400 invalid transition, 400 invalid start code) according to specification.
- [ ] Failed start code offline holds subsequent completion events in needs-attention state without discarding them.

### Responsiveness & Performance
- [ ] No client UI spinner or network operation hangs longer than 15 seconds without a typed timeout/error resolution.
- [ ] Visited job pages, schedule, and active offers render from offline cache/snapshot upon cold start without network connectivity.
- [ ] Weak network or server timeouts never trigger unwanted user logout or session eviction.
- [ ] Offer accept requests under lost response scenarios successfully resolve as accepted without race-condition expiration.

### Geolocation & Geofence
- [ ] Doorstep arrival swipe is never blocked by poor GPS, absent GPS, or denied location permissions.
- [ ] Geolocation events recorded offline store accuracy, timestamp, and confidence metadata and upload successfully on reconnection.
- [ ] Foreground location tracking service displays persistent notification while en route and terminates cleanly upon arrival, cancellation, or sign-out.
- [ ] Locations older than 30 minutes are excluded from matching distance calculations, and idle providers are marked offline after 2 hours without a heartbeat.

### Verification Resources
- [ ] Unit tests (Vitest) cover:
  - Replayer classifier table for all HTTP status codes.
  - `net.ts` timeout and retry behavior.
  - `getBestPosition` fallbacks (cached fix, high-accuracy timeout, permission denied).
  - Event ID reuse across live and queued requests.
  - Per-entry IndexedDB storage isolation.
  - Realtime merge discarding stale incoming events.
- [ ] Database concurrency tests verify exactly one `provider_job_events` row and status transition under concurrent duplicate requests.
- [ ] Playwright E2E tests pass under offline, 2G throttling (250kbps / 1500ms RTT), and flapping network profiles covering:
  - Full job execution offline (on_the_way -> arrived -> start with code -> complete + photo -> reconnect).
  - Lost response recovery via duplicate detection.
  - 401 mid-queue re-authentication without data loss.
  - Wrong offline start code handling.
  - Cold start offline reload with "Saved copy" banner.
  - Sign-out cache purge.
