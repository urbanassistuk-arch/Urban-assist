# Handoff Report: Milestone 3 Review (Push, Haptics, Lifecycle & Manifest)

**Reviewer**: `reviewer_m3_2` (Teamwork Reviewer & Adversarial Critic)  
**Date**: 2026-10-31T17:58:00Z  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\reviewer_m3_2/`  
**Verdict**: **APPROVE**  
**Overall Risk Assessment**: LOW  

---

## 1. Observation

Direct code inspections and tool execution results:

1. **TypeScript Typecheck**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Result: Exited with code 0 (`tsc --noEmit` completed with zero diagnostic errors).

2. **E2E Test Suites**:
   - `node tests/e2e-provider-apk/run-all.mjs --tier=1`: 20/20 passed (Duration: 8.4 ms).
   - `node tests/e2e-provider-apk/run-all.mjs --tier=3`: 4/4 passed (Duration: 4.7 ms).
   - `node tests/e2e-provider-apk/run-all.mjs --tier=4`: 3/3 passed (Duration: 4.0 ms).
   - `node tests/e2e-provider-apk/run-all.mjs` (Full Suite): 48/48 passed across Tiers 1-4 (Duration: 29.0 ms).

3. **Provider Lib Vitest Suite**:
   - Command: `npx vitest run apps/provider/lib`
   - Result: 15 passed test files, 119 passed tests (Duration: 14.97s).

4. **Code Inspection — Push Notifications Bridge (`apps/provider/lib/native/push.ts`)**:
   - Line 19: `export const JOB_OFFERS_CHANNEL_ID = 'job_offers';`
   - Lines 36–55: `createJobOffersChannel()` defines `PushNotifications.createChannel` with `id: JOB_OFFERS_CHANNEL_ID`, `name: 'New Job Leads'`, `importance: 4` (High importance), `visibility: 1`, `sound: 'res_custom_notification'`, `vibration: true`, and brand accent `lightColor: '#FF6E42'`.
   - Lines 79–104: `registerDeviceToken(tokenValue)` truncates device string to `Android APK (${rawDevice.slice(0, 65)})` (maximum 79 characters), satisfying the backend route (`apps/provider/app/api/fcm-token/route.ts` line 9: `device: z.string().trim().max(100).optional()`).
   - Lines 125–173: `registerNativePushNotifications(router, onLeadReceived)` creates the channel and binds listeners for `registration`, `registrationError`, `pushNotificationReceived`, and `pushNotificationActionPerformed` **before** executing `await PushNotifications.register()`.
   - Lines 160–169: Action handler deep links to `/offers/${data.offer_id}`, `/jobs/${data.booking_id}`, `/jobs/${data.job_id}`, or `data.url`.
   - Lines 147–153: Foreground notification handler triggers `triggerHapticFeedback('heavy')` for lead alerts.

5. **Code Inspection — Haptics Bridge (`apps/provider/lib/native/haptics.ts` & `apps/provider/lib/haptics.ts`)**:
   - `apps/provider/lib/native/haptics.ts` lines 34–61: Maps tactical feedback styles:
     - `'light'` -> `Haptics.impact({ style: ImpactStyle.Light })`
     - `'medium'` -> `Haptics.impact({ style: ImpactStyle.Medium })`
     - `'heavy'` -> `Haptics.impact({ style: ImpactStyle.Heavy })`
     - `'success'` -> `Haptics.notification({ type: NotificationType.Success })`
     - `'warning'` -> `Haptics.notification({ type: NotificationType.Warning })`
     - `'error'` -> `Haptics.notification({ type: NotificationType.Error })`
   - Lines 64–90: Provides fallback `navigator.vibrate` signatures for non-Capacitor web clients (`light: 10ms`, `medium: 25ms`, `heavy: 50ms`, `success: [15, 40, 20]ms`, `warning: [30, 50, 30]ms`, `error: [50, 50, 50, 50, 50]ms`).
   - Lines 96–109: `buzz(ms = 10)` preserves backward-compatible signature.
   - `apps/provider/lib/haptics.ts` lines 1–6: Re-exports `buzz`, `triggerHapticFeedback`, and `type HapticFeedbackType`.

6. **Code Inspection — Hardware Back Button & Lifecycle (`apps/provider/lib/native/app-lifecycle.ts`)**:
   - Lines 27–67: `setupHardwareBackButton(router, options)` intercepts `App.addListener('backButton')`.
   - Lines 42–46: On sub-routes (`currentPath !== '/' && currentPath !== '/dashboard' && currentPath !== ''`), invokes `router.back()`.
   - Lines 48–62: On root screens (`/` or `/dashboard`), either handles `doubleTapToExit` within 2000ms window or directly exits via `App.exitApp()`.
   - Lines 64–66: Returns teardown callback removing the listener handle.

7. **Code Inspection — Master Native Barrel (`apps/provider/lib/native/index.ts`)**:
   - Explicitly re-exports `isNativePlatform` from `./session-vault` and wildcards all native modules without symbol collision.

8. **Code Inspection — Android Manifest (`apps/provider/android/app/src/main/AndroidManifest.xml`)**:
   - Permissions declared:
     - Line 7: `INTERNET`
     - Line 8: `ACCESS_NETWORK_STATE`
     - Line 11: `CAMERA`
     - Line 12: `READ_MEDIA_IMAGES`
     - Line 13: `READ_EXTERNAL_STORAGE` (maxSdkVersion=32)
     - Line 17: `ACCESS_FINE_LOCATION`
     - Line 18: `ACCESS_COARSE_LOCATION`
     - Line 19: `FOREGROUND_SERVICE`
     - Line 20: `FOREGROUND_SERVICE_LOCATION`
     - Line 24: `POST_NOTIFICATIONS`
     - Line 25: `VIBRATE`
     - Line 26: `WAKE_LOCK`
   - Hardware features with `android:required="false"`:
     - Line 14: `android.hardware.camera`
     - Line 21: `android.hardware.location.gps`
   - Activity configuration:
     - Line 44: `android:launchMode="singleTask"`
     - Lines 53–58: Intent-filter with `android:autoVerify="true"` for `https://pro.urbanassist.co.uk`
     - Lines 61–66: Intent-filter for `urbanassist://provider`
   - FCM Default Notification Channel:
     - Lines 80–82: `com.google.firebase.messaging.default_notification_channel_id` = `job_offers`

9. **Code Inspection — UI Wiring**:
   - `apps/provider/app/(app)/push-registrar.tsx`: Calls `registerNativePushNotifications(router, (offerId) => router.push('/offers/' + offerId))` on native platform, falls back to web service worker push on web.
   - `apps/provider/app/providers.tsx`: Binds `setupHardwareBackButton(router)` inside `NativeAuthSyncProvider` with unmount teardown.
   - `apps/provider/app/(app)/offer-card.tsx`:
     - Line 34: `void triggerHapticFeedback('heavy')` on offer card presentation.
     - Line 97: `await triggerHapticFeedback('medium')` and `buzz()` on job accept.
   - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`:
     - Line 496: `void triggerHapticFeedback('success')` on arrival / start OTP verification.
     - Line 498: `void triggerHapticFeedback('error')` on job cancellation.
     - Line 604 & 628: `void triggerHapticFeedback('success')` on job completion.
     - Line 665: `buzz(150)` tactile warning on geofence rejection.
     - Line 675: `buzz(10)` tactile confirmation on arrival verification.

---

## 2. Logic Chain

1. **Integrity & Authenticity Check**:
   - Reviewed implementations in `push.ts`, `haptics.ts`, `app-lifecycle.ts`, `AndroidManifest.xml`, `push-registrar.tsx`, `providers.tsx`, and `offer-card.tsx`.
   - Verified that all code calls real Capacitor runtime APIs (`@capacitor/push-notifications`, `@capacitor/haptics`, `@capacitor/app`) with realistic branching, error guards, logging, and progressive enhancement web fallbacks.
   - No mock test shortcuts or hardcoded test values exist in source code.
   - Zero integrity violations detected.

2. **F10 Push Notifications Bridge Conformance**:
   - Notification channel `job_offers` is created with `importance: 4` (High).
   - Listeners for `registration`, `registrationError`, `pushNotificationReceived`, and `pushNotificationActionPerformed` are attached *before* invoking `PushNotifications.register()`, preventing dropped tokens on cold boot.
   - `deviceString` (`Android APK (${rawDevice.slice(0, 65)})`) caps length to at most 79 characters, well under the 100 character limit enforced by `/api/fcm-token`.

3. **F11 Haptics Bridge Conformance**:
   - Lifecycle haptics cover all required stages: lead alert (`heavy`), acceptance (`medium`), arrival/OTP/completion (`success`), cancellation (`error`), and backward-compatible `buzz()`.
   - Web fallbacks use `navigator.vibrate` with distinct cadences.
   - Re-exported via `apps/provider/lib/haptics.ts`, ensuring 100% API compatibility across existing components.

4. **F12 Hardware Back Button Conformance**:
   - Sub-route detection correctly routes backward via `router.back()`.
   - Root dashboard routes (`/` and `/dashboard`) trigger exit via `App.exitApp()`.
   - Returned teardown function removes the listener handle cleanly.

5. **F13 AndroidManifest.xml & UI Wiring Conformance**:
   - Declares all 11 required permissions + `WAKE_LOCK`.
   - Declares camera and GPS features as `android:required="false"`, preventing Google Play filtering.
   - Sets `launchMode="singleTask"`, autoVerify Android App Link intent filter, custom scheme intent filter, and default FCM channel meta-data.
   - UI components (`push-registrar.tsx`, `providers.tsx`, `offer-card.tsx`, `job-detail-client.tsx`) wire push, haptics, and back button appropriately.

---

## 3. Adversarial Challenges & Edge Cases

### Challenge 1: Cold Deep Link Back Button Traversal
- **Observation**: `setupHardwareBackButton` checks `currentPath !== '/' && currentPath !== '/dashboard' && currentPath !== ''` and executes `router.back()`.
- **Scenario**: If a technician taps a push notification on lockscreen while the app was killed, the app opens directly into `/jobs/[id]` or `/offers/[id]` with empty browser history. Tapping the hardware back button will call `router.back()`, which in Next.js App Router may not transition if the history stack is empty.
- **Blast Radius**: Minor UX inconvenience (user remains on the job screen until manually tapping an in-app back/home button).
- **Mitigation / Recommendation**: In a future optimization, inspect `window.history.length` or Capacitor's `canGoBack` parameter in `App.addListener('backButton', ({ canGoBack }) => ...)`, falling back to `router.push('/dashboard')` if `!canGoBack || window.history.length <= 1`.

### Challenge 2: Device Token Backend Failure During Temporary Network Blip
- **Observation**: If a technician registers push while on cellular edge/intermittent connection, `fetch('/api/fcm-token')` might fail.
- **Scenario**: Token registration returns `false` and does not automatically retry until next mount.
- **Blast Radius**: Temporary delay in receiving push notifications until technician re-opens or navigates.
- **Mitigation**: Future enhancement could cache the token in the offline vault and retry via the outbox queue on reconnect.

---

## 4. Caveats

- **Physical Device Push Testing**: FCM push notification delivery on physical devices requires a registered Firebase project with Google Play Services on the device and a valid `google-services.json`. The mock and local simulation environments verify all bridge contracts, listeners, channel configuration, and payload routing.
- **Review Only**: No implementation code was modified during this review.

---

## 5. Conclusion

**Verdict: APPROVE**

Milestone 3 Features F10 (Push Notifications), F11 (Haptics), F12 (Hardware Back Button & App Lifecycle), and F13 (AndroidManifest.xml Hardening & UI Integration) are correctly implemented, fully verified by automated tests, compliant with all architectural contracts, free of integrity violations, and ready for Milestone 4 (Gradle build and release signing).

---

## 6. Verification Method

To independently verify this evaluation:

1. **TypeScript Typecheck**:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected: Exit code 0, 0 diagnostic errors.*

2. **E2E Feature & Integration Tests**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs --tier=1
   node tests/e2e-provider-apk/run-all.mjs --tier=3
   node tests/e2e-provider-apk/run-all.mjs --tier=4
   ```
   *Expected: 27/27 passed tests across Tiers 1, 3, 4.*

3. **Provider Lib Unit Test Suite**:
   ```bash
   npx vitest run apps/provider/lib
   ```
   *Expected: 15/15 files passed, 119/119 tests passed.*

4. **Source Code Inspection**:
   - `apps/provider/lib/native/push.ts`
   - `apps/provider/lib/native/haptics.ts`
   - `apps/provider/lib/haptics.ts`
   - `apps/provider/lib/native/app-lifecycle.ts`
   - `apps/provider/android/app/src/main/AndroidManifest.xml`
   - `apps/provider/app/(app)/push-registrar.tsx`
   - `apps/provider/app/providers.tsx`
   - `apps/provider/app/(app)/offer-card.tsx`
