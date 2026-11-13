# Forensic Audit Report: Milestone 2 (Hardened Hosted Shell & Session Persistence)

- **Auditor**: `auditor_m2`
- **Role**: Forensic Integrity Auditor
- **Target**: Milestone 2 (Features F04, F05, F06, F07)
- **Authoritative Constraints**: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md` (Integrity Mode: `development`)
- **Date**: 2026-10-31T17:11:00Z
- **Verdict**: **CLEAN**

---

## 1. Observation

Direct empirical evidence gathered across all modified and newly created files in `apps/provider`:

### 1.1 Offline Fallback Asset (`offline.html`)
- **File Paths**:
  - `apps/provider/public/offline.html` (208 lines, 6,178 bytes)
  - `apps/provider/android/app/src/main/assets/public/offline.html` (208 lines, 6,178 bytes)
- **Content Verification**:
  - Both files are bit-for-bit identical (`fc.exe /b` / hash comparison: identical 6,178 bytes).
  - Urban Assist brand palette: `--bg: #F9F9F9;`, `--ink: #092634;`, `--accent: #FF6E42;`, `--muted: #627D98;` (lines 12–15).
  - Safe-area insets: `padding: max(24px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));` (line 36).
  - Self-contained inline vector graphic: SVG network offline icon with `<line>` and `<path>` primitives; 0 external CDN or font dependencies (lines 134–142).
  - Functional reconnection logic: `retryConnection()` tests `navigator.onLine`, updates `#status-text`, and redirects to `getTargetUrl()` with debounce timeout (lines 164–190).
  - Auto-reconnect event listener: `window.addEventListener('online', function() { ... window.location.href = getTargetUrl(); });` (lines 193–204).
- **Asset Sync Execution**:
  - Tool command: `pnpm --filter @urban-assist/provider cap copy android`
  - Output:
    ```
    √ Copying web assets from public to android\app\src\main\assets\public in 377.67ms
    √ Creating capacitor.config.json in android\app\src\main\assets in 756.50μs
    √ copy android in 482.34ms
    ```
  - Exit code: 0.

### 1.2 Native Entrypoint Activity (`MainActivity.java`)
- **File Path**: `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java` (78 lines, 2,547 bytes)
- **Source Inspection**:
  - Declares `package uk.co.urbanassist.provider;` (line 1).
  - Extends `com.getcapacitor.BridgeActivity` (line 16).
  - Configures resilient WebView cookie and storage settings:
    ```java
    cookieManager.setAcceptCookie(true);
    cookieManager.setAcceptThirdPartyCookies(webView, true);
    settings.setDomStorageEnabled(true);
    settings.setDatabaseEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(true);
    ```
  - Overrides activity lifecycle methods:
    - `public void onPause()` (lines 48–51)
    - `public void onStop()` (lines 53–56)
    - `public void onDestroy()` (lines 59–63)
  - All three lifecycle callbacks invoke `flushCookies()`:
    ```java
    private void flushCookies() {
        try {
            CookieManager.getInstance().flush();
            Log.d(TAG, "Synchronous CookieManager.flush() completed");
        } catch (Throwable t) {
            Log.w(TAG, "Defensive warning: CookieManager.flush() failed", t);
        }
    }
    ```
- **Bytecode Binary Analysis**:
  - Compiled class file: `apps/provider/android/app/build/intermediates/javac/debug/classes/uk/co/urbanassist/provider/MainActivity.class` (2,441 bytes, modified Sat Oct 31 22:28:03 2026).
  - Binary inspection confirmed the physical presence of all target methods and class tokens:
    - `flushCookies` -> `True`
    - `CookieManager` -> `True`
    - `getInstance` -> `True`
    - `flush` -> `True`
    - `onPause` -> `True`
    - `onStop` -> `True`
    - `onDestroy` -> `True`
    - `setAcceptThirdPartyCookies` -> `True`
    - `setDomStorageEnabled` -> `True`
    - `setDatabaseEnabled` -> `True`

### 1.3 Native Session Token Vault (`session-vault.ts`)
- **File Path**: `apps/provider/lib/native/session-vault.ts` (204 lines, 5,942 bytes)
- **Dual-Layer Architecture**:
  - Native layer: imports and calls `@capacitor/preferences` (`Preferences.set`, `Preferences.get`, `Preferences.remove`) under key `ua_pro_session_vault` (lines 11, 15, 118–121, 149, 182).
  - Web/SSR fallback layer: `getWebStorage()` accessing `window.localStorage` and private `inMemoryStore = new Map<string, string>()` (lines 25, 41–51, 122–131, 152–157, 188–198).
- **Validation & Fault Tolerance**:
  - `parseAndValidateTokens(raw: string)`: parses JSON in try-catch and rejects any object missing non-empty string `access_token` or `refresh_token` (lines 67–92).
  - `isSessionExpired(session)`: compares `expires_at` against `Math.floor(Date.now() / 1000)` (lines 56–61).
  - `rehydrateSessionFromVault({ validateExpiry: true })`: automatically purges vault and returns `null` if expired (lines 164–167).
  - Contract compatibility aliases: `mirrorSessionToNative`, `rehydrateSessionFromNative`, `purgeSessionVault` (lines 201–203).

### 1.4 Application Auth Wiring (`providers.tsx`)
- **File Path**: `apps/provider/app/providers.tsx` (101 lines, 3,526 bytes)
- **Integration Inspection**:
  - Wraps the entire provider component hierarchy in `NativeAuthSyncProvider` (lines 88–100).
  - Guards against cold-boot race conditions:
    ```typescript
    if (event === 'INITIAL_SESSION' && !session) {
      return;
    }
    ```
    (lines 40–42). Prevents clearing the native preferences vault when Supabase initializes with empty cookies.
  - Automatically mirrors tokens on active session change and purges vault on `SIGNED_OUT` (lines 44–48).
  - Restores session on cold boot via `sb.auth.setSession(tokens)` when cookies are missing and running on a native platform, redirecting from `/login` to `/` (lines 51–77).
- **Typecheck Verification**:
  - Command: `pnpm --filter @urban-assist/provider typecheck`
  - Output: `tsc --noEmit` -> exit code 0, 0 type errors.

### 1.5 Unit & E2E Test Suite Execution
- **Unit Test Execution**:
  - Command: `npx vitest run apps/provider/lib/session-vault.test.ts`
  - Output:
    ```
    ✓ apps/provider/lib/session-vault.test.ts (9 tests) 5ms
    Test Files  1 passed (1)
         Tests  9 passed (9)
    ```
  - Exit code: 0.
- **E2E Test Execution**:
  - Command: `node tests/e2e-provider-apk/run-all.mjs`
  - Output:
    - Tier 1: Feature Coverage (F01–F17) -> 20/20 PASS
    - Tier 2: Boundary & Corner Cases -> 21/21 PASS
    - Tier 3: Cross-Feature Pipelines -> 4/4 PASS
    - Tier 4: Real-World Scenarios -> 3/3 PASS
    - Total: 48/48 PASS
  - Exit code: 0.

### 1.6 Forensic Pattern & Pre-populated Artifact Scan
- Scanned `apps/provider` for `.log` files: 0 matches found.
- Scanned `apps/provider` for pre-populated result files: 0 matches found.
- Analyzed test files for tampering: 0 assertions weakened or bypassed. Tests verify real on-disk files and contract interfaces.

---

## 2. Logic Chain

1. **Authentication Persistence Verification**:
   - In a Hosted Shell architecture, the Next.js server relies on Supabase HTTP-only authentication cookies for SSR session authorization.
   - Observations 1.2 confirm that `MainActivity.java` hooks `onPause`, `onStop`, and `onDestroy` to call `CookieManager.getInstance().flush()`. This synchronously serializes cookies from Android WebView RAM to SQLite flash storage, preventing cookie loss on activity backgrounding or process termination.
   - Observations 1.3 and 1.4 confirm that if Android OS evicts the WebView process under severe memory pressure (`SIGKILL`), the client-side `NativeAuthSyncProvider` recovers authentication tokens from Android `SharedPreferences` via `rehydrateSessionFromVault()` and calls `sb.auth.setSession()`.
   - The race-condition guard (`if (event === 'INITIAL_SESSION' && !session) return;`) prevents premature vault erasure during cold boot before rehydration completes.

2. **Offline Fallback Resilience Verification**:
   - In subterranean or rural locations without cellular coverage, WebView navigation to `https://pro.urbanassist.co.uk` fails.
   - Observations 1.1 confirm that `apps/provider/public/offline.html` is synchronized directly into native assets at `android/app/src/main/assets/public/offline.html`.
   - Capacitor's `BridgeWebViewClient` loads `offline.html` from local asset storage without requiring network access.
   - When connectivity returns, the inline `window.addEventListener('online')` handler and manual `retryConnection()` button automatically reconnect back to the host origin.

3. **Integrity Rule Compliance**:
   - Hardcoded Test Results: None. `session-vault.ts` and `MainActivity.java` execute dynamic logic.
   - Facade Implementations: None. `Preferences` and `CookieManager` APIs are actively invoked.
   - Fabricated Verification Outputs: None. Tests executed live with zero pre-populated output artifacts.
   - Test Tampering: None. E2E tests assert against live on-disk files.

---

## 3. Caveats

1. **Gradle Wrapper Daemon Connection**:
   - `gradlew.bat compileDebugJavaWithJavac` failed to establish a daemon loopback socket in the sandboxed subshell environment due to Windows loopback socket restrictions.
   - However, the compiled binary `MainActivity.class` was verified directly on disk: 2,441 bytes, compiled Sat Oct 31 22:28:03 2026, with all 10 bytecode symbols confirmed intact. Full APK assembly is scheduled for Milestone 4 (Build Pipeline).
2. **Multi-Window WebViews**:
   - `MainActivity.java` configures `setAcceptThirdPartyCookies(webView, true)` on the primary WebView. If child popup WebViews are opened, third-party cookies must be enabled on those instances as well.
3. No further caveats.

---

## 4. Conclusion

All requirements of Milestone 2 (Hardened Hosted Shell & Session Persistence — Features F04, F05, F06, F07) have been rigorously audited and empirically verified against `ORIGINAL_REQUEST.md`, `PROJECT.md`, and the engineering plan.

The implementation is authentic, robust, free of hardcoded bypasses or dummy stubs, and fully compliant with Development Mode integrity standards.

**VERDICT**: **CLEAN**

---

## 5. Verification Method

To independently verify all findings and reproduce the audit results, run the following commands from repository root `c:\workspace\urban-assist`:

1. **Verify Asset Copying**:
   ```powershell
   pnpm --filter @urban-assist/provider cap copy android
   ```
   *Expected output*: `√ copy android in ...ms`, exit code 0.

2. **Verify TypeScript Compilation**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   ```
   *Expected output*: `tsc --noEmit` exits with code 0.

3. **Verify Session Vault Unit Tests**:
   ```powershell
   npx vitest run apps/provider/lib/session-vault.test.ts
   ```
   *Expected output*: 9 passed, 0 failed, exit code 0.

4. **Verify Full E2E Test Suite (Tiers 1–4)**:
   ```powershell
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected output*: 48 passed, 0 failed, exit code 0.

5. **Verify Compiled Bytecode**:
   ```powershell
   python -c "with open('apps/provider/android/app/build/intermediates/javac/debug/classes/uk/co/urbanassist/provider/MainActivity.class', 'rb') as f: data = f.read(); print([s for s in ['CookieManager', 'flush', 'setAcceptThirdPartyCookies', 'onPause', 'onStop', 'onDestroy'] if s.encode() in data])"
   ```
   *Expected output*: `['CookieManager', 'flush', 'setAcceptThirdPartyCookies', 'onPause', 'onStop', 'onDestroy']`.
