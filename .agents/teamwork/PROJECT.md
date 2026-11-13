# Project: Urban Assist Provider APK Hardening

## Architecture
- **Client Hosted Shell**: Next.js 16 App Router hosted shell wrapped in Capacitor 6 Android container (`apps/provider`).
- **Data Flow & Outbox**: Write actions generate UUIDv4 `client_event_id` and persist to IndexedDB (`idb-keyval`). The Outbox Replayer serializes requests per booking, classifies responses, applies exponential backoff, and halts on retryable errors.
- **Server API & RPCs**: Next.js API route handlers (`apps/provider/app/api/`) call domain services or directly invoke Supabase PostgreSQL RPCs (`apply_provider_job_event`) which acquire row locks and atomically reserve events.
- **Service Worker & Caching**: Network-first caching with 4s timeout for core document navigations (`public/sw.js`), cache-first chunk retention (7 days), and local IndexedDB job detail snapshots.
- **Native Bridges**: Hardware Geolocation (`@capacitor/geolocation`), Push Notifications (`@capacitor/push-notifications`), and Android Foreground Tracking Service for en-route telemetry.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Persistent `client_event_id` | Generate UUIDv4 before initial live request and reuse across queued replays. | M1 | R1 |
| 2 | Outbox Response Classifier | Classify HTTP responses: 2xx/dup, 408/429/5xx retry, 401 pause, 400 invalid status/code. | M1 | R1 |
| 3 | Jittered Exponential Backoff | Doubling backoff (5s–5m +/- 20%) with per-booking FIFO queue halting. | M1 | R1 |
| 4 | Atomic Event Reservation RPC | `apply_provider_job_event` with `ON CONFLICT DO NOTHING RETURNING` and duplicate handling if at or past target status. | M1 | R1 |
| 5 | IndexedDB Isolation & Persistence | Independent keys (`outbox:<id>`, `outbox:index`, `outbox:photo:<id>`) with `navigator.storage.persist()`. | M1 | R1 |
| 6 | Realtime Merge Outbox Filter | Discard incoming realtime events older than pending local outbox events for that booking. | M1 | R1 |
| 7 | Offline Start Code Step & Copy | Label "Code will be checked when you're back online" and dead-letter store UI. | M1 | R1 |
| 8 | Copy & Android Sync Fixes | Fix `app/offline/page.tsx:16` and `public/offline.html:145`; ensure `CAPACITOR_ENV=development` sync succeeds. | M1 | R1 |
| 9 | Centralized Network Client (`lib/net.ts`) | Central fetch client with explicit timeouts (10s read, 15s write, scaled upload), retries, and typed results. | M2 | R2 |
| 10 | Tri-State Connectivity Derivation | Merge `@capacitor/network`, `navigator.onLine`, and lightweight `HEAD /api/health` RTT probes. | M2 | R2 |
| 11 | Outbox Auto-Replay Triggers | Trigger replays on app resume and connectivity state transitions. | M2 | R2 |
| 12 | Idempotent Offer Acceptance & Locking | Server locking with 10s grace, duplicate success if already won, and client suppressing `/expire` during in-flight accept. | M3 | R2 |
| 13 | Queued Cash Confirmation | Persistent idempotency keys for cash collection (`POST /api/cash-confirm`) with outbox queueing. | M3 | R2 |
| 14 | Queued Availability, Chat, Reviews | Idempotent offline queueing for availability toggles, chat messages, and reviews. | M3 | R2 |
| 15 | Non-Queued Auth & KYC | Strict non-queueing for OTP login and KYC/avatar uploads (timeout/retry only). | M3 | R2 |
| 16 | Realtime Reconnect Resync | Disconnect/reconnect full sync with 30s polling fallback; mount offer listener in `(app)/layout.tsx`. | M3 | R2 |
| 17 | FCM Foreground Offer Notifications | High-priority FCM payload with offer summary triggering offer fetch on receive. | M3 | R2 |
| 18 | Photo Decoupling | Status completed committed first; photo uploaded asynchronously via `POST /api/jobs/[id]/photo`. | M4 | R5 |
| 19 | Adaptive Photo Compression | Client compression (target ≤400KB, 1280px q0.7; 1024px on data-saver) + IndexedDB photo Blob states. | M4 | R5 |
| 20 | Service Worker 4s Navigation Cache | Network-first 4s timeout caching for `/`, `/jobs/[id]`, `/schedule`, `/offers/[id]` with `x-ua-cached` header. | M5 | R3 |
| 21 | Build Chunk 7-Day Retention | Cache-first static chunk caching with 7-day retention of prior build chunks across SW updates. | M5 | R3 |
| 22 | Customer Data Privacy Purge | Cache addresses/phones only for active/upcoming bookings; purge 24h post-completion and wipe on sign-out. | M5 | R3 |
| 23 | Local Job Detail Snapshot Overlay | Hydrate visited job details from IndexedDB overlaying pending outbox entries for offline cold starts. | M5 | R3 |
| 24 | Fault-Tolerant Auth Middleware | Catch network timeouts in `packages/db/src/middleware.ts`; do not redirect to `/login` on unreachable server. | M5 | R3 |
| 25 | Offline Map Graceful Degradation | Replace Google Maps iframes with address text and native deep-links (`geo:`, Google Maps URL). | M5 | R3 |
| 26 | Pinned Offline Fallback Page | `public/offline.html` auto-retry backoff, build-variant target, and "Can't reach Urban Assist". | M5 | R3 |
| 27 | Non-Blocking Doorstep Arrival | Never block arrival swipe on poor/missing GPS; tag confidence as `high`, `low`, or `none`. | M6 | R4 |
| 28 | Geolocation Fallback Chain | `lib/native/geolocation.ts` returns cached fix immediately, attempts high accuracy with 20s timeout, never throws. | M6 | R4 |
| 29 | Android Foreground Tracking Service | Persistent notification ("On the way to [area]"), recording distance-filtered points (100m / 60s) buffered locally. | M6 | R4 |
| 30 | Location Telemetry Migration & Batch API | Database migration for accuracy/confidence and endpoint `POST /api/provider/location/batch`. | M6 | R4 |
| 31 | Matching Distance Staleness Cutoff | Ignore provider locations older than 30 minutes for distance ranking in matching engine. | M7 | R4 |
| 32 | Inactivity Offline Heartbeat Threshold | Automatically set idle providers offline after 2 hours without heartbeat. | M7 | R4 |
| 33 | APK Release URL Guardrail | Build script assertion that `server.url` points to production domain before compiling release APK. | M8 | R6 |
| 34 | Client Bundle & Bandwidth Optimization | Defer non-critical scripts, `next/dynamic` lazy-load for chat/charts/maps, respect data-saver. | M8 | R6 |
| 35 | PII-Scrubbed Sentry & Admin View | Sentry telemetry for queue age, dead-letters, duplicates, and location confidence + admin unconfident view. | M8 | R6 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | P0 Outbox Reliability & Atomic Event Reservation | Features 1–8 | None | DONE (Iteration 2 Gate Passed) |
| M2 | P1a Centralized Net Utility & Connectivity Banner | Features 9–11 | M1 | DONE (Iteration 1 Gate Passed) |
| M3 | P1b Idempotent Actions & Realtime Resync | Features 12–17 | M2 | PLANNED |
| M4 | P4 Photo Decoupling & Adaptive Compression | Features 18–19 | M1 | PLANNED |
| M5 | P2 Service Worker Caching & Offline Snapshots | Features 20–26 | M2 | PLANNED |
| M6 | P3 Geolocation Never-Block & Foreground Tracking | Features 27–30 | M1 | PLANNED |
| M7 | P3b Matching Staleness & Inactivity Heartbeat | Features 31–32 | M6 | PLANNED |
| M8 | P5 APK Release Guardrails & Observability | Features 33–35 | M5, M7 | PLANNED |
| M_E2E | E2E Testing Suite (Dual Track) | Comprehensive Opaque-Box E2E Test Suite (Tiers 1–4, 50-run network flapping harness, CDP 2G throttling profiles) | None (in parallel) | DONE (TEST_READY.md) |
| M_FINAL | Final Milestone: 100% E2E Pass + Adversarial Hardening | Phase 1 (100% E2E Pass) + Phase 2 (Tier 5 Adversarial Coverage Hardening) | M1–M8, M_E2E | PLANNED |

## Interface Contracts
### Client Outbox ↔ Server Job Status Transition
- Endpoint: `PATCH /api/jobs/[id]/status`
- Request Headers: `Content-Type: application/json`
- Request Body:
  ```ts
  {
    status: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled';
    client_event_id: string; // UUIDv4 generated prior to live attempt
    occurred_at: string; // ISO 8601
    start_code?: string; // 4 digits
    cancellation_reason?: string;
    location?: {
      lat: number;
      lng: number;
      accuracy?: number;
      confidence: 'high' | 'low' | 'none';
      source?: 'gps' | 'network' | 'cached' | 'manual';
    };
  }
  ```
- Response (200 OK):
  ```ts
  {
    id: string;
    status: string;
    duplicate: boolean; // true if already applied or booking at/past status
  }
  ```
- Response Error Codes:
  - `400 invalid_status_transition`: Re-read booking status; if at/past target, treat as duplicate.
  - `400 invalid_start_code`: Move entry to dead-letter store; hold subsequent events.
  - `401 unauthorized`: Pause queue; trigger `refreshSession()`.
  - `408 / 429 / 5xx`: Retain in queue with jittered exponential backoff.

### Decoupled Photo Upload
- Endpoint: `POST /api/jobs/[id]/photo`
- Request: `multipart/form-data` with `photo` (File/Blob), `client_event_id` (UUIDv4)
- Response (200 OK): `{ ok: true, storage_path: string, duplicate: boolean }`

### Central Network Utility (`lib/net.ts`)
- Function: `netFetch<T>(url: string, init?: NetRequestInit): Promise<NetResult<T>>`
- `NetResult<T>`:
  ```ts
  | { kind: 'ok'; data: T; status: number }
  | { kind: 'offline'; error: string }
  | { kind: 'timeout'; error: string }
  | { kind: 'auth'; status: 401; error: string }
  | { kind: 'conflict'; status: 409; error: string }
  | { kind: 'server'; status: number; error: string }
  ```

## Code Layout
- `apps/provider/lib/net.ts`: Centralized network client (owned by M2)
- `apps/provider/lib/storage.ts`: Persistent storage & IndexedDB coordinator (owned by M1)
- `apps/provider/lib/outbox.ts`: Outbox queue, replayer, and response classifier (owned by M1)
- `apps/provider/lib/native/geolocation.ts`: Geolocation bridge & fallback chain (owned by M6)
- `apps/provider/public/sw.js`: Service worker caching & offline documents (owned by M5)
- `apps/provider/public/offline.html`: Offline fallback page (owned by M1 & M5)
- `apps/provider/app/api/jobs/[id]/photo/route.ts`: Dedicated photo upload endpoint (owned by M4)
- `apps/provider/app/api/provider/location/batch/route.ts`: Batch location endpoint (owned by M6)
- `apps/provider/app/api/health/route.ts`: Reachability health check endpoint (owned by M2)
- `packages/db/src/middleware.ts`: Auth session middleware (owned by M5)
- `packages/domain/src/matching/services/matching-engine.ts`: Offer locking & location staleness (owned by M3 & M7)
- `supabase/migrations/`: New migrations for location telemetry and schemas (owned by M1 & M6)
- `tests/e2e-provider-apk/`: Opaque-box E2E test suite (owned by M_E2E)
