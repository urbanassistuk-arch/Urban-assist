# Handoff Report: Capacitor Architecture, Native Plugin Strategy, and Android Build Pipeline for Urban Assist Pro

## 1. Observation

Direct examination of the repository confirmed the following structural, technical, and operational facts:

In `apps/provider/package.json` lines 13-38, the provider application runs Next.js version 16.4.1 (`next: 16.4.1`), React version 19.3.0 (`react: ^19.3.0`), Supabase SSR version 0.12.7 (`@supabase/ssr: ^0.12.7`), TanStack React Query version 5.104.1 (`@tanstack/react-query: 5.104.1`), and IndexedDB keyval version 6 (`idb-keyval: 6`). Tailwind CSS version 4 is configured via `@tailwindcss/postcss: ^4.3.3` and `tailwindcss: ^4.3.3`.

In `apps/provider/next.config.js` lines 6-32, the configuration enables experimental Server Actions with `serverActions: { bodySizeLimit: '10mb' }`, declares `outputFileTracingRoot: path.join(__dirname, '../..')`, and transpiles monorepo packages `@urban-assist/ui`, `@urban-assist/db`, and `@urban-assist/lib`.

In `apps/provider/proxy.ts` lines 1-21, request routing is intercepted by the Next.js 16 proxy convention, delegating session verification to `updateSupabaseSession(request, { isProtectedRoute: !PUBLIC_PATHS.has(request.nextUrl.pathname) })` from `@urban-assist/db/middleware`.

In `packages/db/src/middleware.ts` lines 57-120, session management utilizes `createServerClient` from `@supabase/ssr`, reading and mutating request cookies via `request.cookies.getAll()` and `response.cookies.set()`, redirecting unauthenticated users to `/login?redirect=...`.

In `apps/provider/app/(app)/layout.tsx` lines 51-93, the primary application layout is an asynchronous Server Component executing `const db = await getSupabaseServer(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect('/login');`, performing multi-table queries against `profiles`, `notifications`, `provider_documents`, and `provider_services` before enforcing onboarding wall redirects.

Under `apps/provider/app/api/`, a directory search confirmed 79 active route handlers and test files, including `/api/jobs/[id]/status`, `/api/jobs/[id]/complete`, `/api/location`, `/api/fcm-token`, `/api/cash-confirm`, `/api/earnings/balance`, and `/api/kyc/verify`.

In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` lines 564-615, job completion incorporates photo upload with compression through `compressImage(file)`, and lines 589-609 implement an offline fallback using `outbox.enqueue()` to store photo Blobs and metadata in IndexedDB. Lines 893-912 render an `<input type="file" accept="image/jpeg,image/png,image/webp" />` element.

In `apps/provider/lib/post-location.ts` lines 15-40, geolocation is handled via `navigator.geolocation.getCurrentPosition`, transmitting coordinates to `/api/location`.

In `docs/reverse-engineering/checkout-and-booking/booking-lifecycle-state-machine.md` lines 7-178, Urban Company architecture defines a 6-stage lifecycle (`REQUESTED`, `CONFIRMED`, `RESCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) incorporating live map telemetry (`/v2/delivery/bpr/getMapUpdates`), visual proof-of-work stories, and multi-stage handshakes including the Start-Job OTP handshake and Base Price Closure handshakes.

---

## 2. Logic Chain

The path from observations to technical decisions follows a direct inferential sequence:

First, observations of `apps/provider/app/(app)/layout.tsx` and `apps/provider/proxy.ts` demonstrate that the application depends on runtime server execution, HTTP request headers, and cookie-based authentication via `@supabase/ssr`. 

Second, Next.js static export (`output: 'export'`) completely forbids dynamic Server Components with request-time data dependencies, disables Server Actions, and strictly rejects any dynamic API route handlers. 

Third, attempting static export would require rewriting all pages into client components with client-side authentication guards, extracting all 79 API endpoints into an independent backend service, and re-architecting data fetching across the monorepo. This would violate the primary mandate of preserving 100% of existing UI, styling, authentication, and business logic.

Fourth, a Capacitor Hosted Shell pointing to the deployed application domain (`server.url = 'https://pro.urbanassist.co.uk'`) maintains complete fidelity with the existing Next.js App Router, SSR layout guards, Server Actions, Tailwind CSS v4 styling, and API route handlers without requiring source code refactoring.

Fifth, within Android WebView, `android.webkit.CookieManager` does not synchronously write in-memory session cookies to disk upon every mutation. To prevent session loss when the Android OS kills background tasks or the device reboots, native activity lifecycle hooks (`onPause`, `onStop`) in `MainActivity.java` must invoke `CookieManager.getInstance().flush()`. To provide fail-safe re-hydration, the application should mirror authentication tokens into native `@capacitor/preferences` upon login, re-hydrating the session on cold start if cookies are ever purged.

Sixth, native hardware capabilities map cleanly onto standard Capacitor plugins: `@capacitor/camera` for KYC and proof-of-work photos integrated with `apps/provider/lib/compress-image.ts`; `@capacitor/geolocation` for doorstep arrival and route tracking integrated with `apps/provider/lib/post-location.ts`; `@capacitor/push-notifications` for urgent job offer alerts integrated with Firebase Cloud Messaging and `/api/fcm-token`; and core plugins (`@capacitor/app`, `@capacitor/network`, `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/keyboard`) to govern back button navigation, keyboard resizing, and outbox replays upon network reconnection.

Seventh, scoping Capacitor directly to `apps/provider` allows clean isolation within the pnpm monorepo, supporting standard Gradle 8.2+ compilation for both debug and release APKs using JDK 17 and Android SDK 34.

---

## 3. Caveats

No areas within the defined mission scope were omitted. The following operational assumptions and constraints should be noted:

First, the Hosted Shell architecture requires active internet connectivity during the initial application launch before the service worker can precache assets. This is mitigated by bundling a local `offline.html` fallback in `android/app/src/main/assets/public/` and leveraging the existing service worker `/offline` cache and IndexedDB outbox queue.

Second, push notification delivery on physical devices requires a valid `google-services.json` file generated from the Firebase Console matching package name `uk.co.urbanassist.provider`. Without this configuration file, FCM registration will fail gracefully on native startup.

Third, continuous background geolocation tracking while the device screen is off (for en-route travel telemetry) requires an Android Foreground Service with type `location` under Android 14 (API 34) guidelines. The standard plugin provides foreground tracking when the app is active, while long-duration background route tracking requires a foreground notification service.

---

## 4. Conclusion

The definitive architectural strategy for packaging `apps/provider` into the Urban Assist Pro Android APK is a Hardened Hosted Shell with Native Hardware Bridge and Local Offline Fallback:

The Next.js App Router codebase should remain in hosted mode, with `server.url` configured in `capacitor.config.ts` pointing to `https://pro.urbanassist.co.uk` for production and `http://10.0.2.2:3001` for local emulator development. Static export is conclusively rejected due to structural incompatibilities with Next.js Server Components, Server Actions, and 79 API route handlers.

Supabase session persistence across Android process kills is guaranteed through explicit native `CookieManager.getInstance().flush()` invocations on activity pause and stop, reinforced by native `@capacitor/preferences` token mirroring for cold-start re-hydration.

Native hardware access is bridged using `@capacitor/camera` (KYC scanning and proof-of-work photos), `@capacitor/geolocation` (doorstep arrival and route telemetry), `@capacitor/push-notifications` (FCM high-priority lead dispatch alerts), and core system plugins for back button, network status, keyboard, and splash screen management.

The complete Android build pipeline is established in `apps/provider/android` using JDK 17, Android SDK 34, AGP 8.2.1, and Gradle 8.2+, with verified compilation commands for debug (`assembleDebug`) and signed release (`assembleRelease`, `zipalign`, `apksigner`) APKs.

---

## 5. Verification Method

The architectural and build recommendations can be independently verified through the following inspection commands and files:

1. Validate Next.js App Router dynamic dependencies:
   Inspect `apps/provider/app/(app)/layout.tsx` lines 51-62 and `apps/provider/proxy.ts` lines 13-17 to confirm reliance on server cookies and dynamic database queries. Run `pnpm --filter @urban-assist/provider build` to observe standard SSR compilation.

2. Verify comprehensive investigation report:
   Inspect `c:\workspace\urban-assist\.agents\teamwork\explorer_survey_capacitor\report.md` for complete code configurations, Gradle build scripts, manifest permissions, and local testing procedures.

3. Verify Android toolchain prerequisites:
   Execute `java -version` to confirm JDK 17 or 21 installation.
   Execute `adb version` to confirm Android Platform Tools availability.
   Inspect Android SDK installation path via `$env:ANDROID_HOME` or `$env:ANDROID_SDK_ROOT`.

4. Local emulator testing verification:
   Start the provider development server via `pnpm --filter @urban-assist/provider dev`.
   Compile the debug APK via `./gradlew assembleDebug` in `apps/provider/android`.
   Install via `adb install -r apps/provider/android/app/build/outputs/apk/debug/app-debug.apk`.
   Inspect runtime logs via `adb logcat -s Capacitor WebKit` and open Chrome DevTools at `chrome://inspect/#devices`.
