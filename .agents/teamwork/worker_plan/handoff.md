# Handoff Report: Provider Android APK Capacitor Engineering Plan

**Agent**: `worker_plan`  
**Milestone**: M5 / Plan Authoring  
**Deliverable**: `docs/plans/provider-android-apk-capacitor-engineering-plan.md`  
**Date**: 2026-10-31  

---

## 1. Observation

1. **Monorepo Topology and Next.js Configuration**:
   - `apps/provider/package.json` declares `"name": "@urban-assist/provider"`, `"dependencies": { "next": "16.4.1", "react": "^19.3.0", "@supabase/ssr": "^0.12.7", "@supabase/supabase-js": "2.117.2", "tailwindcss": "^4.3.3" }`.
   - `apps/provider/next.config.js` configures standard Node.js server compilation, transpiling packages `@urban-assist/ui`, `@urban-assist/db`, and `@urban-assist/lib`, with `experimental.serverActions.bodySizeLimit: '10mb'`. `output: 'export'` is not present.
   - `apps/provider/proxy.ts` implements Next.js middleware calling `updateSupabaseSession` on all non-static paths, verifying `@supabase/ssr` cookies and redirecting unauthenticated requests to `/login`.

2. **App Router Structure**:
   - `apps/provider/app/(app)/layout.tsx` is an async Server Component directly invoking `await getSupabaseServer()` and `await db.auth.getUser()`, and evaluating database checks for KYC documents and provider services.
   - `apps/provider/app/api/` contains 79 route handlers performing server-side mutations, Stripe Connect payouts, and database queries.
   - Dynamic pages (`app/(app)/page.tsx`, `app/(app)/jobs/[id]/page.tsx`, `app/(app)/earnings/page.tsx`) explicitly declare `export const dynamic = 'force-dynamic'`.

3. **Client Utilities & Hardware Hooks**:
   - `apps/provider/lib/compress-image.ts` implements `compressImage(file, { maxEdge, quality, minBytes })` using `createImageBitmap` and HTML5 Canvas downsampling.
   - `apps/provider/lib/post-location.ts` implements `postCurrentLocation()`, querying `navigator.geolocation.getCurrentPosition` and posting `{ lat, lng }` to `/api/location`.
   - `apps/provider/lib/outbox.ts` implements a persistent offline queue using IndexedDB (`idb-keyval`), queuing `status` and `complete` events with Blobs and replaying them on network restoration.

4. **Reverse-Engineered Urban Company Blueprints**:
   - `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md` defines the 6-stage lifecycle: `REQUESTED` -> `ACCEPTED` -> `ON_THE_WAY` -> `ARRIVED` -> `IN_PROGRESS` -> `COMPLETED`.
   - Start OTP verification is governed by Supabase PostgreSQL stored procedure `verify_booking_start_code` with `SELECT ... FOR UPDATE` row-level locks and 5-attempt limits.
   - Proof of work requires tamper-resistant visual evidence (`VisualProofOfWorkStories`) capturing pre-work and post-work state.

5. **Deliverable Written**:
   - File written to `docs/plans/provider-android-apk-capacitor-engineering-plan.md` with 1,204 lines and 53,938 bytes.

---

## 2. Logic Chain

1. **Architectural Feasibility**:
   - Observation 1 and 2 demonstrate that `apps/provider` relies fundamentally on dynamic server rendering, Server Components reading request cookies, Server Actions handling 10MB payloads, and 79 API route handlers.
   - Static export (`output: 'export'`) completely prohibits dynamic route handlers, disables Server Actions, and causes `next build` to fail when encountering request headers or cookies.
   - Therefore, a Hardened Hosted Shell (`server.url = 'https://pro.urbanassist.co.uk'` or `'http://10.0.2.2:3001'`) is the only architecture that preserves 100% of UI, styling, authentication, and business logic without rewrite.

2. **Session Persistence**:
   - Observation 1 shows that authentication relies on `@supabase/ssr` cookies.
   - In Android WebViews, `android.webkit.CookieManager` retains cookies in memory and only asynchronously flushes to disk, which risks session loss when the Android OS kills the process in the background.
   - Therefore, lifecycle overrides in `MainActivity.java` (`onPause`, `onStop`, `onDestroy`) invoking `CookieManager.getInstance().flush()`, complemented by a token mirroring vault using `@capacitor/preferences`, guarantee session durability across task termination and device reboots.

3. **Native Bridge Integration**:
   - Observation 3 shows existing browser-based implementations (`navigator.geolocation`, `createImageBitmap`, `idb-keyval`).
   - By creating unified bridge abstractions in `apps/provider/lib/native/` (`camera.ts`, `geolocation.ts`, `push.ts`, `haptics.ts`), the application can invoke native Android hardware APIs (`@capacitor/camera`, `@capacitor/geolocation`, `@capacitor/push-notifications`) when `Capacitor.isNativePlatform() === true`, while gracefully falling back to browser standards in development and web previews.

4. **State Machine & Handshake Enforcement**:
   - Observation 4 confirms that the 6-stage booking lifecycle requires strict geofencing (< 100m doorstep arrival via Haversine formula), zero-trust Start OTP verification (RPC `verify_booking_start_code` with Upstash Redis rate limits), and photographic proof-of-work compliance.
   - The engineering plan maps these exact handshakes to UI triggers in `job-detail-client.tsx` and API handlers in `app/api/jobs/[id]/`.

5. **Build & Release Pipeline**:
   - A deterministic Android build pipeline requires JDK 17, Android SDK 34, AGP 8.2.1, and Gradle 8.2+.
   - Scaffolding via `pnpm --filter @urban-assist/provider cap:sync` copies web assets and offline fallbacks, `./gradlew assembleDebug` produces the test APK, and `./gradlew assembleRelease` combined with `zipalign` and `apksigner` produces a production-ready, cryptographically verified APK.

---

## 3. Caveats

1. **Google Services Configuration**:
   - Generating a live debug or release APK with working FCM push notifications requires a valid `google-services.json` file registered with the package name `uk.co.urbanassist.provider` in the Firebase Console. The plan provides the Gradle configuration and placeholder structure, but developers must download their project's authentic `google-services.json`.
2. **Foreground Service Battery Optimization**:
   - Continuous background GPS tracking during the `on_the_way` phase requires Android 14 `FOREGROUND_SERVICE_LOCATION` permissions. Aggressive vendor battery optimizers (e.g. Xiaomi MIUI / Samsung OneUI) may require providers to whitelist the app from battery optimization.

---

## 4. Conclusion

The definitive, comprehensive engineering plan has been authored and published at `docs/plans/provider-android-apk-capacitor-engineering-plan.md`. It covers all 7 core phases requested:
- Executive Summary & Architectural Evaluation Matrix (Hosted Shell vs. Static Export).
- Phase 1: Capacitor Core Initialization, Monorepo Topology, `capacitor.config.ts`, and `offline.html` fallback.
- Phase 2: Runtime Architecture, Supabase Session Engine, `MainActivity.java` cookie flushing, and token re-hydration.
- Phase 3: Native Hardware Bridges for Camera, Geolocation, Push Notifications (FCM), Haptics, and System Navigation.
- Phase 4: Operational Lifecycle & Urban Company 6-stage FSM alignment (Arrival geofence, Start OTP RPC, Proof of Work).
- Phase 5: Android Build, Gradle Pipeline, Keystore Generation, and Release Signing (`apksigner`).
- Phase 6: Local Verification, Device Testing, DevTools debugging, and 13-test QA Acceptance Matrix.

---

## 5. Verification Method

1. **File Existence & Integrity Check**:
   - Verify file existence: `docs/plans/provider-android-apk-capacitor-engineering-plan.md`.
   - Verify non-empty and substantive content (>1,000 lines, >50KB).
   ```powershell
   Get-Item docs/plans/provider-android-apk-capacitor-engineering-plan.md | Select-Object Name, Length, LastWriteTime
   ```

2. **Content Coverage Verification**:
   - Confirm all required sections exist using ripgrep or pattern matching:
     - "Comparative Architectural Matrix"
     - "apps/provider/capacitor.config.ts"
     - "MainActivity.java"
     - "apps/provider/lib/native/camera.ts"
     - "apps/provider/lib/native/geolocation.ts"
     - "apps/provider/lib/native/push.ts"
     - "verify_booking_start_code"
     - "assembleDebug"
     - "assembleRelease"
     - "apksigner verify"
     - "TC-01" through "TC-13"

3. **Invalidation Conditions**:
   - The plan would be invalidated if Next.js were downgraded below version 16, if `@supabase/ssr` were replaced with a non-cookie transport, or if the Android target SDK were reduced below API Level 24.
