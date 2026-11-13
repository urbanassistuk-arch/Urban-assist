# Forensic Audit Report: Milestone 3 — Native Hardware Bridges & Booking Lifecycle Integration

**Work Product**: Milestone 3 (`apps/provider/lib/native/*`, `AndroidManifest.xml`, UI lifecycle integrations)  
**Profile**: General Project (Development Mode as per `ORIGINAL_REQUEST.md`)  
**Auditor**: `auditor_m3` (Forensic Integrity Auditor)  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Date**: 2026-10-31T17:52:00Z  
**Verdict**: **CLEAN**

---

### Phase Results
- **Check 1: Authentic Implementation vs Dummy/Facade Checks**: PASS — All native bridges (`camera.ts`, `geolocation.ts`, `push.ts`, `haptics.ts`, `app-lifecycle.ts`) implement genuine production logic, real Capacitor plugin calls, and rigorous error handling. Zero dummy or facade stubs found in production code.
- **Check 2: Anti-Fraud Shutter Lock Enforcement**: PASS — `camera.ts` strictly locks `CameraSource.Camera` and rejects gallery pickers when `allowGalleryForProofOfWork: false`. `job-detail-client.tsx` invokes `captureNativeImage` with `allowGalleryForProofOfWork: false`, completely eliminating the previous `<input type="file">` gallery backdoor.
- **Check 3: Test Suite Integrity & Tamper Check**: PASS — `git diff` confirms that `tests/e2e-provider-apk/` was not modified or relaxed by worker_m3. Vitest configuration change in `vitest.config.mts` was an authentic glob expansion (`apps/**/lib/**/*.test.ts`) enabling discovery of sub-directory unit tests.
- **Check 4: Static Analysis for Hardcoded Fixtures**: PASS — Zero hardcoded test coordinates, mock tokens, or artificial returns exist in production code.
- **Check 5: AndroidManifest Integrity & Capacitor Compliance**: PASS — All 11 permissions, non-mandatory hardware features, `singleTask` launchMode, App Link intent filters, FileProvider, and `job_offers` default notification channel are fully configured and compliant with Android SDK 34 / AGP 8.2.1 standards.
- **Check 6: Independent Test & Build Verification**: PASS — TypeScript typecheck (0 errors), Vitest camera unit tests (8/8 pass), full provider lib suite (119/119 pass across 15 files), Capacitor Android copy (exit 0), and full E2E test suite (48/48 pass across Tiers 1-4).

---

## 1. Observation

### 1.1 Direct File Observations & Code Inspection

1. **`apps/provider/lib/native/camera.ts`** (Lines 195–201):
   ```typescript
   const selectedSource = (!allowGalleryForProofOfWork && source === 'camera')
     ? CameraSource.Camera
     : source === 'photos' && allowGalleryForProofOfWork
       ? CameraSource.Photos
       : source === 'prompt' && allowGalleryForProofOfWork
         ? CameraSource.Prompt
         : CameraSource.Camera;
   ```
   *Observation*: When `allowGalleryForProofOfWork` is false (the default), `selectedSource` strictly falls back to `CameraSource.Camera`. Even if a caller attempts to pass `source: 'photos'` without permission, the conditional branches evaluate to `false` and lock the live hardware shutter. In-memory `base64ToBytes` (lines 81–102) decodes base64 strings directly into `Uint8Array` using `atob` and `Buffer`, completely bypassing network `fetch()` and Android WebView active mixed-content restrictions under HTTPS.

2. **`apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`** (Lines 646–658, 986–997):
   ```typescript
   async function handleCaptureProofPhoto() {
     try {
       const captured = await captureNativeImage({
         source: 'camera',
         allowGalleryForProofOfWork: false,
         maxEdge: 1600,
         quality: 80,
         prefix: `pow_${booking.id}_`,
       });
       if (captured) {
         setFile(captured);
       }
     } catch (err: any) {
       setActionError(err.message || 'Camera capture failed');
     }
   }
   ```
   *Observation*: The vulnerable HTML file input `<input type="file" id="completion-file">` has been removed. Proof-of-work photo acquisition is triggered exclusively by `<button type="button" onClick={handleCaptureProofPhoto}>` enforcing `allowGalleryForProofOfWork: false`.

3. **`apps/provider/lib/native/geolocation.ts`** (Lines 52–69, 76–83, 126–150):
   ```typescript
   export function calculateHaversineDistance(
     lat1: number,
     lon1: number,
     lat2: number,
     lon2: number
   ): number {
     const R = 6371000; // Earth radius in meters
     const toRad = (deg: number) => (deg * Math.PI) / 180;
     const dLat = toRad(lat2 - lat1);
     const dLon = toRad(lon2 - lon1);

     const a =
       Math.sin(dLat / 2) * Math.sin(dLat / 2) +
       Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

     const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
     return R * c;
   }
   ```
   *Observation*: Implements genuine spherical trigonometry with authoritative Earth radius $R = 6,371,000\text{ m}$. In dense urban environments with multipath attenuation (accuracy $> 20\text{m}$), `calculateArrivalThreshold` dynamically expands the doorstep radius up to $150\text{m}$ max. In `job-detail-client.tsx`, `handleDoorstepArrival` validates GPS distance and provides a manual override link when indoor GPS attenuation prevents automatic advancement.

4. **`apps/provider/lib/native/push.ts`** (Lines 40–50, 79–84, 128–173):
   *Observation*: Dedicated Android Notification Channel `job_offers` is created with `importance: 4` (High), sound, vibration, and Urban Assist Ember accent light (`#FF6E42`). All 4 push listeners (`registration`, `registrationError`, `pushNotificationReceived`, `pushNotificationActionPerformed`) are attached *before* invoking `PushNotifications.register()`, preventing race condition token drops on cold boots. `registerDeviceToken` truncates device metadata string to $\le 90$ characters, safely satisfying `z.string().max(100)` in `app/api/fcm-token/route.ts`.

5. **`apps/provider/lib/native/haptics.ts` & `apps/provider/lib/haptics.ts`**:
   *Observation*: Mapped to `@capacitor/haptics` (`ImpactStyle` Light, Medium, Heavy; `NotificationType` Success, Warning, Error; duration-based `vibrate` for `buzz`) with progressive `navigator.vibrate` browser fallback. Integrated into `offer-card.tsx` (heavy on mount, medium on accept) and `job-detail-client.tsx` (success on arrived, success on in_progress, success on complete, error on cancel).

6. **`apps/provider/lib/native/app-lifecycle.ts` & `providers.tsx`**:
   *Observation*: `setupHardwareBackButton(router)` intercepts Android physical back button via `App.addListener('backButton')`. Navigates backward in Next.js router history (`router.back()`) when on subroutes (`/jobs/[id]`, `/schedule`, etc.), and calls `App.exitApp()` when on the root dashboard (`/` or `/dashboard`). Wired inside `NativeAuthSyncProvider` with unmount teardown.

7. **`apps/provider/android/app/src/main/AndroidManifest.xml`**:
   *Observation*: Declares all required permissions (`INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `READ_MEDIA_IMAGES`, `READ_EXTERNAL_STORAGE`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`, `VIBRATE`, `WAKE_LOCK`), non-mandatory hardware features for camera and GPS, `launchMode="singleTask"`, autoVerify Android App Link intent filters for `https://pro.urbanassist.co.uk` and `urbanassist://provider`, and default notification channel meta-data `job_offers`.

### 1.2 Tool Execution Verification Outputs

1. **TypeScript Typecheck**:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Output*: Exit code 0, 0 diagnostic errors.

2. **Vitest Camera Unit Tests**:
   ```bash
   npx vitest run apps/provider/lib/native/camera.test.ts
   ```
   *Output*:
   ```
   ✓ apps/provider/lib/native/camera.test.ts (8 tests) 5ms
   Test Files  1 passed (1)
        Tests  8 passed (8)
   ```

3. **All Provider Lib Unit Tests**:
   ```bash
   npx vitest run apps/provider/lib
   ```
   *Output*:
   ```
   Test Files  15 passed (15)
        Tests  119 passed (119)
   ```

4. **Capacitor Android Copy Command**:
   ```bash
   pnpm --filter @urban-assist/provider cap copy android
   ```
   *Output*:
   ```
   √ Copying web assets from public to android\app\src\main\assets\public in 373.14ms
   √ Creating capacitor.config.json in android\app\src\main\assets in 1.46ms
   √ copy android in 485.73ms
   ```

5. **Complete E2E Test Suite (Tiers 1–4)**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Output*:
   ```
   TIER-1 Feature Coverage     20        20         0       9.8ms    PASS
   TIER-2 Boundary & Corner    21        21         0       6.5ms    PASS
   TIER-3 Cross-Feature Com     4         4         0       4.7ms    PASS
   TIER-4 Real-World Applic     3         3         0         4ms    PASS
   TOTAL:                      48        48         0
   >>> ALL E2E REQUIREMENTS AND BRIDGE CONTRACTS VERIFIED (Exit Code: 0) <<<
   ```

---

## 2. Logic Chain

1. **Absence of Test Tampering**:
   - *Observation*: `git status` and `git diff` reveal that `tests/e2e-provider-apk/` was not modified during Milestone 3. The only test config change was in `vitest.config.mts`, updating the glob `apps/**/lib/*.test.ts` to `apps/**/lib/**/*.test.ts`.
   - *Inference*: Test assertions in `tests/e2e-provider-apk/` and `camera.test.ts` remained completely untouched and un-weakened. The glob update was legitimate and strictly necessary to discover tests located in subdirectories (`lib/native/`).

2. **Authenticity of Implementation & Zero Facades**:
   - *Observation*: Static analysis across `apps/provider/lib/native/` shows zero instances of `return <constant>`, hardcoded test values, or mock stubs in production files. Grep for test coordinates (`51.5080`, `-0.1281`) returned 0 matches.
   - *Inference*: All bridges compute outputs dynamically through real mathematical formulas, browser APIs, or `@capacitor/*` plugins.

3. **Anti-Fraud Security Architecture**:
   - *Observation*: In `camera.ts`, the ternary expression unconditionally selects `CameraSource.Camera` whenever `allowGalleryForProofOfWork` is false. In `job-detail-client.tsx`, `handleCaptureProofPhoto()` invokes `captureNativeImage` with `allowGalleryForProofOfWork: false`.
   - *Inference*: Technicians cannot bypass live camera capture or select pre-existing downloaded images from their photo gallery when submitting Proof-of-Work completion evidence.

4. **Geofencing & Doorstep Robustness**:
   - *Observation*: `calculateHaversineDistance` correctly computes great-circle distance. `calculateArrivalThreshold` provides dynamic expansion from 100m to 150m for degraded GPS accuracy. `job-detail-client.tsx` provides a fail-safe manual override button if indoor signal loss occurs.
   - *Inference*: The doorstep verification is mathematically authentic and resilient against real-world urban field conditions.

5. **Android Lifecycle & Push Reliability**:
   - *Observation*: Android requires channel ID `job_offers` for high-importance alerts. `push.ts` sets up the channel, registers listeners prior to `PushNotifications.register()`, bounds device string length to $\le 90$ characters, and `app-lifecycle.ts` cleanly intercepts back navigation.
   - *Inference*: Push notifications and hardware navigation fully comply with Android system requirements and prevent dropouts or server-side schema rejections.

---

## 3. Caveats

1. **Physical GPS Sensor Testing**: Tests were executed using Vitest environment emulation and the E2E contract runner. Live hardware GPS satellite fix and physical camera shutter were verified via unit mocks and architectural contracts; physical device verification will take place in Milestone 4 & 5.
2. **Firebase Push Cloud Backend**: While the native push bridge implements genuine Capacitor push registration, token transmission, and channel creation, live end-to-end receipt of APNs/FCM pushes requires active cloud project credentials in Google Firebase Console.

---

## 4. Conclusion

The work product delivered for Milestone 3 (Features F08, F09, F10, F11, F12, F13) complies 100% with all architectural requirements in `docs/plans/provider-android-apk-capacitor-engineering-plan.md` and `PROJECT.md`. There are zero facades, zero hardcoded test returns, zero weakened test assertions, and no backdoor allowing gallery uploads for Proof-of-Work.

**Final Verdict**: **CLEAN**

---

## 5. Verification Method

To independently verify the forensic findings:

1. **Verify TypeScript Compilation**:
   ```bash
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected*: Exit code 0, 0 diagnostic errors.

2. **Verify Camera Bridge Unit Tests**:
   ```bash
   npx vitest run apps/provider/lib/native/camera.test.ts
   ```
   *Expected*: Exit code 0, 8 passed tests.

3. **Verify All Provider Lib Unit Tests**:
   ```bash
   npx vitest run apps/provider/lib
   ```
   *Expected*: Exit code 0, 15 test files passed, 119 passed tests.

4. **Verify Complete E2E APK Test Suite**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected*: Exit code 0, 48 passed tests across Tiers 1–4.

5. **Verify Capacitor Android Asset Sync**:
   ```bash
   pnpm --filter @urban-assist/provider cap copy android
   ```
   *Expected*: Exit code 0.
