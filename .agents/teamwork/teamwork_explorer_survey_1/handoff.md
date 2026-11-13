# Architectural Survey Report: Client Application & Capacitor 6 Hosted Shell Hardening

**Agent**: teamwork_explorer_survey_1  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\teamwork_explorer_survey_1`  
**Milestone**: Survey Phase  
**Timestamp**: 2026-11-02T07:30:00Z  

---

## 1. Observation

### 1.1 Next.js App Router Structure & Layouts (`apps/provider/app/`)
* **Framework & Tooling**: Next.js 16.4.1, React 19.3.0, Turbopack, Tailwind CSS 4 (`apps/provider/package.json:55-70`).
* **Root Layout & Providers** (`apps/provider/app/layout.tsx:12-54` & `providers.tsx:27-115`):
  * Root layout loads local variable fonts (`Outfit`, `JetBrains Mono`) without external Google fonts calls.
  * `Providers` wraps the application in `QueryClientProvider` and `NativeAuthSyncProvider`.
  * `NativeAuthSyncProvider` listens to `sb.auth.onAuthStateChange` to mirror active sessions into Android native `SharedPreferences` via `@urban-assist/native` (`mirrorSessionToVault`) and attempts cold-boot recovery via `rehydrateSessionFromVault()`.
  * Sets up hardware back button navigation with `setupHardwareBackButton(router)` (`providers.tsx:93-98`).
  * Mounts UI primitives: `<Toaster />`, `<ServiceWorkerRegistrar />`, and `<AppStatus />`.
* **Authenticated App Layout** (`apps/provider/app/(app)/layout.tsx:51-117`):
  * Implemented as an async Server Component validating session (`db.auth.getUser()`), provider profile (`profiles.role === 'provider'`), KYC documents (`id`, `selfie`), and approved service categories.
  * Mounts `<PushRegistrar />`, `<OfflineBanner />`, and `<OutboxReplayer />` directly inside `<AppShell>`.
  * **Critical Observation**: Does **NOT** mount any realtime offer listener. Realtime offer listening is currently confined to `apps/provider/app/(app)/dashboard.tsx:47-75`, meaning providers on `/jobs/[id]`, `/schedule`, or `/earnings` never receive real-time offer dispatches without navigating back to `/`.
  * Realtime disconnect/reconnect resilience, resync fetching, and 30s polling fallbacks are currently missing.
* **Job Detail & Execution Client** (`apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`):
  * **Arrival Geofencing** (lines 945–955):
    ```ts
    const permitted = isArrivalPermitted(distance, devicePos.accuracy ?? 10);
    if (!permitted) {
      setBusy(false);
      const threshold = calculateArrivalThreshold(devicePos.accuracy ?? 10);
      buzz(150); // tactile warning
      setActionError(
        `Doorstep geofence check: You are ${Math.round(distance)}m from the customer address. You must be within ${Math.round(threshold)}m to mark arrived.`
      );
      return;
    }
    ```
    Directly halts arrival and blocks provider progression if GPS fix accuracy or distance fails the geofence calculation.
  * **Photo Coupling & Completion** (lines 806–832):
    In `uploadCompletion`, the photo compression and FormData submission occur in the same single network call to `POST /api/jobs/${booking.id}/complete`. On network failure, the photo blob and completion notes are queued together in `outbox.enqueue({ kind: 'complete', notes, photo })`.
  * **Offline Start Code Copy**:
    No explicit UI copy exists stating `"Code will be checked when you're back online"`.
  * **Cash Collection** (lines 734–758):
    `confirmCash` executes an un-idempotent raw `fetch('/api/cash-confirm')` without client event identifiers, timeout fallbacks, or outbox retry queueing.
  * **Routing Maps & External Assets** (lines 1050–1057):
    Directly renders a Google Maps iframe (`<iframe src={mapUrl} ... />`). No offline text fallback or native deep-link degradation when offline or on data-saver mode.
  * **Offline Snapshot Overlay**:
    `JobDetailPage` (`apps/provider/app/(app)/jobs/[id]/page.tsx:6-18`) is `export const dynamic = 'force-dynamic'` and relies exclusively on SSR `loadJobDetail`. If network connectivity is absent on cold boot, RSC loading fails with no IndexedDB snapshot fallback.
* **Offline Routes & Fallbacks**:
  * `apps/provider/app/offline/page.tsx:16-19`:
    Contains copy: `"Check your connection and try again. Job updates saved on this device are sent when you reconnect. If an update can't be saved, the job screen says so instead of pretending it worked."`
  * `apps/provider/public/offline.html:144-150`:
    Header is `<h1>No Connection</h1>` and paragraph is `"Urban Assist Pro cannot reach the platform servers. Updates you saved before losing connection stay on this device and are sent when you reconnect."`
    Has no automated backoff retry logic (only an `onclick="retryConnection()"` and `window.addEventListener('online')`).

---

### 1.2 Client Libraries & Storage Architecture (`apps/provider/lib/`)
* **Central Network Layer (`lib/net.ts`)**:
  * **Does not exist**. The file `apps/provider/lib/net.ts` is absent from the filesystem.
  * Current network requests are executed via raw `fetch()` calls scattered across components with unstandardized timeouts (`STATUS_TIMEOUT_MS = 15_000`, `COMPLETION_TIMEOUT_MS = 30_000`, `WRITE_TIMEOUT_MS = 15_000`).
* **Storage & Persistence (`lib/storage.ts` & `lib/outbox.ts`)**:
  * `lib/storage.ts` does not exist.
  * `lib/outbox.ts` (lines 1–594) implements an IndexedDB queue via `idb-keyval` (`outbox:index`, `outbox:entry:<id>`, `outbox:photo:<id>`, `outbox:dead:index`, `outbox:dead:entry:<id>`).
  * Response classification in `classifyReply` (`outbox.ts:266-296`):
    * 2xx with `duplicate: true` -> `'duplicate'`.
    * 2xx without duplicate -> `'applied'`.
    * 401 -> `{ kind: 'auth' }`.
    * 408, 429, >=500 -> `{ kind: 'retry', error }`.
    * 400 with `invalid_status_transition` -> checks `isAtOrPastStatus(serverStatus, targetStatus)`.
    * Other 4xx -> `{ kind: 'needs_attention', error }`.
  * **Gap**: Does not maintain independent snapshot storage for visited job details.
  * **Gap**: `requestPersistentStorage()` calls `navigator.storage?.persist?.()`, but failures are swallowed without exposing UI warnings when persistent storage or IndexedDB is disabled.
* **Native Geolocation Bridge (`apps/provider/lib/native/geolocation.ts`)**:
  * Implements `getNativeCurrentPosition(options?: PositionOptions)` with default timeout of 12000ms.
  * Uses `@capacitor/geolocation` on native platforms and `navigator.geolocation` in browsers.
  * **Gap**: Does not return cached/last-known position immediately before initiating high-accuracy GPS refinement.
  * **Gap**: Does not implement a 20s timeout fallback treating null as `unknown` rather than hard failure.
  * **Gap**: Does not track location confidence levels (`high`, `low`, `none`).
  * **Gap**: Antipodal coordinate calculations in `calculateHaversineDistance` can trigger `NaN` under floating point inaccuracies (`adversarial-stress.test.ts:461-466`).
  * **Gap**: Completely lacks an Android foreground en-route tracking service implementation (`100m / 60s` distance filtering with local point buffering).
* **Supabase Client & Auth State Handling**:
  * Web/browser client initialized in `@urban-assist/db/browser`.
  * Session synchronization in `@urban-assist/db/middleware` (`packages/db/src/middleware.ts:96-119`):
    ```ts
    const { data: { user }, error: userError } = await db.auth.getUser();
    if (!user && options.isProtectedRoute) {
      // Redirects immediately to login URL
      return markPrivate(copySessionCookies(response, NextResponse.redirect(loginUrl)));
    }
    ```
    **Critical Vulnerability**: Network timeouts or unreachable Supabase auth endpoints result in `user === null` and immediately redirect providers to `/login`, wiping provider context during flapping network conditions.

---

### 1.3 Service Worker & Offline Assets (`apps/provider/public/`)
* **Service Worker (`apps/provider/public/sw.js`)**:
  * 75 lines total. Extremely basic static asset caching:
    * `STATIC_PREFIXES = ['/_next/static/', '/images/', '/icon-', '/urban-assist.svg']`.
    * Pre-caches only `/offline`.
    * Bypassed entirely when `DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname)`.
  * **Missing Capabilities**:
    * Does **NOT** provide network-first caching with a 4s timeout for core document routes (`/`, `/jobs/[id]`, `/schedule`, `/offers/[id]`).
    * Does **NOT** set `x-ua-cached` timestamp headers for saved copy indications.
    * Does **NOT** trigger hard navigation on failed RSC fetch requests.
    * In `activate`, purges all non-current caches (`caches.delete(k)`), failing the 7-day retention requirement for previous build static chunks.
    * Does **NOT** implement the 24-hour expiration policy for cached customer sensitive data (addresses, phone numbers).
* **Offline HTML Fallback (`apps/provider/public/offline.html`)**:
  * Static single-file HTML/CSS/JS with zero external assets.
  * Pinned target URL resolver (`lines 154–164`):
    ```js
    function getTargetUrl() {
      if (document.referrer && (document.referrer.indexOf('urbanassist.co.uk') !== -1 || document.referrer.indexOf('10.0.2.2') !== -1)) {
        return document.referrer;
      }
      if (window.Capacitor && window.Capacitor.DEBUG) {
        return 'http://10.0.2.2:3001';
      }
      return 'https://provider.urbanassist.co.uk';
    }
    ```
  * Bit-for-bit mirrored in `apps/provider/android/app/src/main/assets/public/offline.html` (verified by `offline-fallback.test.ts:23-27`).

---

### 1.4 Capacitor & Android Shell Configuration
* **Capacitor Configuration (`apps/provider/capacitor.config.ts`)**:
  * `appId: 'uk.co.urbanassist.provider'`, `appName: 'Urban Assist Pro'`.
  * `server.url`: Driven by `CAPACITOR_ENV === 'production' ? 'https://provider.urbanassist.co.uk' : 'http://10.0.2.2:3001'`.
  * `server.errorPath: 'offline.html'`.
* **Android Manifest (`apps/provider/android/app/src/main/AndroidManifest.xml`)**:
  * Declares: `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`.
  * **Gap**: Does **NOT** declare an Android `<service>` element under `<application>` for background/foreground tracking.
* **MainActivity (`apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java`)**:
  * Extends `BridgeActivity`.
  * Configures WebView cookie acceptance, DOM storage, and executes synchronous `CookieManager.getInstance().flush()` on `onPause`, `onStop`, and `onDestroy`.
* **Build Script & Release Guardrails (`apps/provider/scripts/build-apk.mjs`)**:
  * Compiles debug APK via `./gradlew assembleDebug` and release APK via `./gradlew assembleRelease` followed by `zipalign` and `apksigner`.
  * **Critical Gap**: Does **NOT** inspect `android/app/src/main/assets/capacitor.config.json` before building release APKs to verify that `server.url` strictly points to `https://provider.urbanassist.co.uk`. In fact, `android/app/src/main/assets/capacitor.config.json:7` currently has:
    ```json
    "server": {
      "url": "http://10.0.2.2:3001",
      "cleartext": true
    }
    ```
    Building release APKs right now without running a production sync will bake the local emulator loopback URL into production releases.

---

### 1.5 Observability & Bundling Architecture
* **Sentry Configuration (`apps/provider/instrumentation-client.ts:18-49`)**:
  * Configured via `@sentry/nextjs` using tunnel `/api/monitoring`.
  * Scans and scrubs PII with `scrubSentryEvent` and `scrubSentrySpan`.
  * **Gap**: Does not track queue age, dead-letter count, duplicate event occurrences, or location confidence metrics.
* **Bundle Optimization**:
  * Chat component (`ChatThread`) is bundled synchronously into `job-detail-client.tsx`.
  * `WeeklyEarningsChart` is imported statically in `earnings-client.tsx:9`.
  * No `next/dynamic` lazy loading wrappers exist for chat, earnings charts, or routing maps.
  * Photo compression (`lib/compress-image.ts:28`) defaults to `maxEdge = 1600, quality = 0.8, minBytes = 600_000` without data-saver adaptation (`≤400KB`, `1280px` JPEG `q0.7`; `1024px` on data-saver).

---

## 2. Logic Chain

```
[Observation 1.1: job-detail-client.tsx:947-955 blocks arrival on geofence failure]
  + [Observation 1.2: geolocation.ts lacks cached fix return & confidence flags]
  --> [Inference A: Any GPS drift, indoor signal attenuation, or permission prompt immediately stops provider arrival, breaking field workflow]

[Observation 1.1: uploadCompletion couples photo compress & status PATCH into /complete]
  + [Observation 1.2: outbox.ts stores photo Blobs together in CompleteEntry]
  --> [Inference B: Poor mobile uplink or large photos delay or fail job completion, risking stranded bookings and duplicate status retries]

[Observation 1.2: packages/db/src/middleware.ts:101 redirects to /login on !user]
  + [Observation 1.1: App router SSR layouts enforce getSupabaseServer().auth.getUser()]
  --> [Inference C: Flapping cellular data triggers network timeout during auth validation, resulting in provider session eviction/logout while active in the field]

[Observation 1.3: sw.js caches only /offline and static chunks]
  + [Observation 1.1: /jobs/[id] is force-dynamic SSR without snapshot overlay]
  --> [Inference D: Cold starting the app offline or navigating between active jobs under zero signal renders blank screens or error pages]

[Observation 1.4: capacitor.config.json currently has url "http://10.0.2.2:3001"]
  + [Observation 1.4: build-apk.mjs lacks release server.url validation]
  --> [Inference E: Production release APK compilation is vulnerable to accidentally packaging local loopback development endpoints]
```

---

## 3. Caveats
* **Live Android Device Testing**: Physical hardware testing with native GPS sensors and real camera hardware requires Android device deployment or emulator automation outside read-only exploration mode.
* **Supabase Production Migrations**: While `20261102090000_provider_job_event_reservation.sql` is present locally, live DB RPC verification requires local Supabase container execution.
* **No Standing Violations**: The investigation strictly respected read-only boundaries; no application code or migrations were created or modified during this turn.

---

## 4. Conclusion
The Urban Assist Provider APK hosted shell requires systematic hardening across its client architecture, network resilience, offline caching, and native hardware bridges to satisfy requirements R1–R7:
1. **Network & Outbox (R1, R2)**: Create `lib/net.ts` and `lib/storage.ts`; decouple photo storage from metadata status entries; mount the realtime offer listener at the root app shell `(app)/layout.tsx` with 30s polling fallbacks; enforce idempotency keys on offer acceptance and cash confirmations.
2. **Auth & Offline Resilience (R3)**: Refactor middleware in `packages/db/src/middleware.ts` to prevent session eviction on network timeouts; expand Service Worker (`public/sw.js`) with network-first 4s timeout caching and `x-ua-cached` headers; establish IndexedDB snapshot overlays for visited job details.
3. **Geolocation & Native Service (R4)**: Refactor `lib/native/geolocation.ts` into a fail-open pipeline (cached fix -> high accuracy refinement -> confidence tagging) that never blocks doorstep arrival; register an Android foreground tracking service with persistent notification in `AndroidManifest.xml`.
4. **Photo Decoupling & Compression (R5)**: Split job completion into status event first, followed by asynchronous photo compression (target ≤400KB, 1280px q0.7; 1024px data-saver) uploading to `POST /api/jobs/[id]/photo`.
5. **APK Release Guardrails & Observability (R6)**: Enforce production `server.url` validation in `scripts/build-apk.mjs` and Gradle; add Sentry queue age and location confidence telemetry; lazy-load heavy components (`next/dynamic`).

---

## 5. Verification Method

### 5.1 Static & Codebase Inspection
* Verify presence of `lib/net.ts` and `lib/storage.ts`:
  ```bash
  ls apps/provider/lib/net.ts apps/provider/lib/storage.ts
  ```
* Inspect `apps/provider/app/(app)/layout.tsx` for mounted offer listener.
* Verify `apps/provider/android/app/src/main/assets/capacitor.config.json` has `url: "https://provider.urbanassist.co.uk"` when `CAPACITOR_ENV=production`.

### 5.2 Unit & Component Test Suite
Execute the Vitest test suites for outbox, native bridge, and offline fallback:
```bash
pnpm vitest run apps/provider/lib/outbox.test.ts
pnpm vitest run apps/provider/lib/offline-fallback.test.ts
pnpm vitest run apps/provider/lib/native/adversarial-stress.test.ts
```

### 5.3 Build Verification
Run the build script under debug and release modes:
```bash
node apps/provider/scripts/build-apk.mjs --type=debug --skip-sync
```

### 5.4 Invalidation Conditions
* If `apps/provider/lib/native/geolocation.ts` throws errors on denied permissions or missing GPS fixes.
* If a release APK compiles when `capacitor.config.json` points to `http://10.0.2.2:3001` or any non-production origin.
* If navigating to `/jobs/[id]` under simulated offline mode forces a redirect to `/login`.
