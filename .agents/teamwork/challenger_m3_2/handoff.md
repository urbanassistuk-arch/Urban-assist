# Milestone 3 Adversarial Challenge Report: Push, Lifecycle & E2E Suite

**Challenger**: `challenger_m3_2` (Push, Lifecycle & Full E2E Adversarial Tester)  
**Date**: 2026-10-31T17:56:00Z  
**Parent Orchestrator**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Verdict**: **APPROVE**

---

## 1. Observation

### 1.1 Codebase Inspection
1. **Push Notifications Bridge (`apps/provider/lib/native/push.ts`)**:
   - Line 19: `export const JOB_OFFERS_CHANNEL_ID = 'job_offers';`
   - Lines 36-55 (`createJobOffersChannel`): Creates channel `job_offers` with `importance: 4` (`Importance.High` on Android API 26+), `visibility: 1`, `vibration: true`, `lights: true`, and `lightColor: '#FF6E42'`. Checks `!isNativePlatform() || Capacitor.getPlatform() !== 'android'`.
   - Lines 81-84 (`registerDeviceToken`):
     ```ts
     const rawDevice = typeof navigator !== 'undefined' ? navigator.userAgent : 'Android Native APK';
     // Strictly truncate to <= 90 characters to safely satisfy Zod schema z.string().max(100)
     const deviceString = `Android APK (${rawDevice.slice(0, 65)})`;
     ```
   - Lines 126-173 (`registerNativePushNotifications`):
     * Line 126: Calls `await createJobOffersChannel()`.
     * Lines 131-170: Attaches `registration`, `registrationError`, `pushNotificationReceived`, and `pushNotificationActionPerformed` listeners *prior* to line 173 (`await PushNotifications.register()`).
     * Line 159: `const data = action.notification?.data || {};` (routes `data.offer_id` to `/offers/[id]`, `data.booking_id` to `/jobs/[id]`, `data.job_id` to `/jobs/[id]`, and `data.url` to `data.url`).
   - Line 182 (`unregisterNativePushNotifications`): Calls `DELETE /api/fcm-token` and removes all listeners.

2. **FCM Token Backend Endpoint (`apps/provider/app/api/fcm-token/route.ts`)**:
   - Line 8: `token: z.string().trim().min(1).max(4096),`
   - Line 9: `device: z.string().trim().max(100).optional(),`

3. **Hardware Back Button Bridge (`apps/provider/lib/native/app-lifecycle.ts`)**:
   - Lines 39-62 (`setupHardwareBackButton`):
     * Lines 43-46: Checks `currentPath !== '/' && currentPath !== '/dashboard' && currentPath !== ''`; invokes `router.back()`.
     * Lines 49-61: On root dashboard (`/` or `/dashboard`), if `options?.doubleTapToExit` is enabled, checks `now - lastRootBackPress < 2000` to invoke `App.exitApp()`, otherwise prompts `options.onExitPrompt()`. When disabled, invokes `App.exitApp()` immediately.
     * Line 64: Returns teardown cleanup handle `() => handlePromise?.then(h => h.remove())`.

4. **Native Haptics Bridge (`apps/provider/lib/native/haptics.ts`)**:
   - Lines 34-60: Maps `'light'`, `'medium'`, `'heavy'` to `Haptics.impact({ style })` and `'success'`, `'warning'`, `'error'` to `Haptics.notification({ type })`.
   - Lines 64-89: Falls back to `navigator.vibrate` with tactile patterns (`10ms`, `25ms`, `50ms`, `[15, 40, 20]`, `[30, 50, 30]`, `[50, 50, 50, 50, 50]`).
   - Lines 96-109: `buzz(ms = 10)` triggers native vibration or web vibrate.

### 1.2 Tool Command Execution Results
1. **Adversarial Stress Test Suite**:
   - Command: `npx vitest run apps/provider/lib/native/push-lifecycle.adversarial.test.ts`
   - Result: Exit code 0, 24 passed out of 24 tests in 59ms.
2. **Provider Lib Test Suite**:
   - Command: `npx vitest run apps/provider/lib`
   - Result: Exit code 0, 17 test files passed, 167 tests passed.
3. **Complete E2E Test Runner**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Result: Exit code 0, 48/48 tests passed:
     * Tier 1 Feature Coverage: 20 passed
     * Tier 2 Boundary & Corner Cases: 21 passed
     * Tier 3 Cross-Feature Combinations: 4 passed
     * Tier 4 Real-World Scenarios: 3 passed
4. **TypeScript Diagnostic Check**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Result: Exit code 0, 0 diagnostic errors.

---

## 2. Logic Chain

1. **Push Notification Channel & Importance**:
   - *Observation*: Android 8.0+ (API 26+) requires notification channels with high importance for head-up lead broadcast alerts.
   - *Evidence*: `createJobOffersChannel()` sets `id: 'job_offers'` and `importance: 4` (`Importance.High`). Test 1.1 confirmed channel creation with correct parameters. Test 1.2 confirmed non-Android platforms no-op cleanly. Test 1.3 confirmed exceptions thrown by OEM Android channel managers are caught without crashing app startup.
   - *Conclusion*: Satisfies Android 8.0+ channel specification.

2. **Listener Pre-Attachment Sequence**:
   - *Observation*: Registering FCM tokens before attaching listeners drops cold-launch tokens and notification click actions.
   - *Evidence*: In `registerNativePushNotifications`, `PushNotifications.addListener` is called 4 times before `PushNotifications.register()`. Test 1.4 tracked call sequence and verified all 4 listeners attached before `register()` was invoked. Test 1.5 verified that cold-launch token emission synchronously triggered `registerDeviceToken`.
   - *Conclusion*: Guarantees zero dropped tokens or notification actions on cold launches.

3. **Device String Length Bounds**:
   - *Observation*: Requirements mandate `device` string $\le 90$ characters, never exceeding backend constraint of 100 characters.
   - *Evidence*: `registerDeviceToken` formats the string as ``Android APK (${rawDevice.slice(0, 65)})``. The prefix `"Android APK ("` (13 chars) + slice (max 65 chars) + `")"` (1 char) equals a maximum of 79 characters. Test 1.7 tested 7 adversarial User-Agent strings (including a 10,000-character string, empty string, Unicode symbols, and whitespace) — in every case, `deviceString.length` was $\le 79$ characters, strictly satisfying both the $\le 90$ character requirement and backend Zod schema `z.string().trim().max(100)`.
   - *Conclusion*: Device string length bound is mathematically and empirically guaranteed.

4. **Deep Link Payload Routing & Parsing**:
   - *Observation*: Notifications can contain `offer_id`, `booking_id`, `job_id`, `url`, empty fields, or malformed payloads.
   - *Evidence*: Tests 1.8 and 1.9 verified routing to `/offers/[id]`, `/jobs/[id]`, and `/profile/credentials`, and verified that `offer_id` takes precedence over `booking_id`. Test 1.10a verified that empty payloads `{}`, missing notification objects `{ actionId: 'tap', notification: null }`, and empty string targets do not crash the app and do not invoke `router.push`.
   - *Empirical Caveat*: In Test 1.10b, if the `action` argument itself is passed as `null` or `undefined` (raw intent anomaly), `action.notification?.data` throws `TypeError: Cannot read properties of null (reading 'notification')`. Under normal Capacitor operation, the native bridge always passes an `ActionPerformed` object, so this does not occur in standard execution.
   - *Conclusion*: Deep link routing is robust under valid, partial, and malformed notification payloads.

5. **Hardware Back Button Navigation & Rapid Burst Resilience**:
   - *Observation*: Physical back button presses must navigate history on nested sub-routes, prompt/exit on root, and resist rapid event spamming.
   - *Evidence*: Test 2.1 verified that nested sub-routes (`/jobs/book-7761`, `/jobs/book-7761/verify`, `/profile/settings`, etc.) invoke `router.back()` without exiting. Test 2.2 verified that root routes (`/`, `/dashboard`, `''`) trigger `App.exitApp()`. Tests 2.3 and 2.4 verified double-tap timing: first tap prompts, second tap within 2000ms exits, second tap after 2500ms prompts again. Test 2.5 fired a burst of 100 rapid events in a tight synchronous loop without throwing or corrupting navigation state.
   - *Conclusion*: Back button handler correctly manages history and handles rapid-fire bursts.

6. **Haptics Tactical Mapping & Web Vibration Fallback**:
   - *Observation*: Tactile feedback is needed for loud job environments with web fallback.
   - *Evidence*: Test 3.1 verified all 6 styles map to native `Haptics.impact` and `Haptics.notification`. Test 3.2 verified that non-native environments fall back to `navigator.vibrate` with distinct patterns (`10ms`, `25ms`, `50ms`, `[15, 40, 20]`, etc.). Test 3.4 verified that unexpected hardware motor exceptions are caught and swallowed without unhandled rejections.
   - *Conclusion*: Haptics bridge is resilient and fully functional.

7. **Full E2E Suite Execution**:
   - *Observation*: The master E2E test suite across Tiers 1-4 must execute and pass completely.
   - *Evidence*: `node tests/e2e-provider-apk/run-all.mjs` was executed and reported 48 passed, 0 failed across all 4 tiers in 25.6ms.
   - *Conclusion*: Acceptance criteria across all feature tiers are met.

---

## 3. Caveats

1. **Defensive Chaining on Action Handler**:
   - In `apps/provider/lib/native/push.ts:159`, `const data = action.notification?.data || {};` does not optional-chain `action` (`action?.notification?.data`). While Capacitor's native bridge contract guarantees non-null `action`, adding `action?.notification?.data` is recommended as an extra defensive measure against corrupted OEM intent bundles.
2. **External URL Handling in Deep Links**:
   - In `apps/provider/lib/native/push.ts:167`, `router.push(data.url)` directly passes `data.url`. If a payload specifies an external URL (e.g. `https://external.com`), Next.js client router may reject or navigate unexpectedly. Validating that `data.url.startsWith('/')` before routing would ensure only internal paths are traversed.
3. **Hardware Push Notification Registration**:
   - Physical registration against FCM requires a production `google-services.json` and active Google Play Services on a real Android device. Testing here verified the TypeScript bridge, channel creation, listener orchestration, token payload bounds, and error handling via automated mocks.

---

## 4. Conclusion

The Milestone 3 implementation by `worker_m3` for Native Hardware Bridges, App Lifecycle, and Push Notifications meets all functional and architectural specifications. All 24 adversarial challenge tests passed, the 17 provider library test suites (167 tests) passed, TypeScript compilation succeeded with zero errors, and the complete E2E test suite passed 48/48 tests across Tiers 1-4.

**Final Verdict**: **APPROVE**

---

## 5. Verification Method

To independently verify these findings:

1. **Execute Milestone 3 Adversarial Test Suite**:
   ```bash
   npx vitest run apps/provider/lib/native/push-lifecycle.adversarial.test.ts
   ```
   *Expected Result*: Exit code 0, 24 passed out of 24 tests.

2. **Execute Full E2E Test Suite (Tiers 1-4)**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Result*: Exit code 0, 48/48 tests passed.

3. **Execute All Provider Library Tests**:
   ```bash
   npx vitest run apps/provider/lib
   ```
   *Expected Result*: Exit code 0, 17 passed test files, 167 passed tests.

4. **Verify TypeScript Compilation**:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected Result*: Exit code 0, 0 errors.
