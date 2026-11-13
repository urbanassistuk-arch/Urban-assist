# Milestone 1 (Iteration 2) Gradle & Build Variant Exploration Report

**Agent**: `explorer_m1_it2_2`  
**Milestone**: M1 (Iteration 2)  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_2`  
**Date**: `2026-10-31T12:46:00Z`  

---

## 1. Observation

### 1.1 Root Failure Reproduction
- **Command**:
  ```cmd
  cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices --no-daemon"
  ```
- **Verbatim Error Output**:
  ```
  > Task :app:processDebugGoogleServices FAILED

  FAILURE: Build failed with an exception.

  * What went wrong:
  Execution failed for task ':app:processDebugGoogleServices'.
  > No matching client found for package name 'uk.co.urbanassist.provider.debug' in C:\workspace\urban-assist\apps\provider\android\app\google-services.json
  ```
- **Contrast Command**:
  ```cmd
  cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processReleaseGoogleServices --no-daemon"
  ```
  **Output**: `> Task :app:processReleaseGoogleServices UP-TO-DATE` / `BUILD SUCCESSFUL in 7s`.

### 1.2 Inspection of `apps/provider/android/app/build.gradle`
In `apps/provider/android/app/build.gradle`:
- Lines 1-6:
  ```groovy
  apply plugin: 'com.android.application'

  // Defensive check: Apply Google Services plugin only when google-services.json is present.
  if (file("google-services.json").exists()) {
      apply plugin: 'com.google.gms.google-services'
  }
  ```
- Lines 18-24 (`defaultConfig`):
  ```groovy
  namespace "uk.co.urbanassist.provider"
  compileSdkVersion rootProject.ext.compileSdkVersion ?: 34

  defaultConfig {
      applicationId "uk.co.urbanassist.provider"
      minSdkVersion rootProject.ext.minSdkVersion ?: 24
      targetSdkVersion rootProject.ext.targetSdkVersion ?: 34
  ```
- Lines 35-50 (`signingConfigs`):
  ```groovy
  signingConfigs {
      release {
          if (ksPath != null && ksPass != null && kAlias != null && kPass != null) {
              // Keystore configuration
          }
      }
  }
  ```
- Lines 52-68 (`buildTypes`):
  ```groovy
  buildTypes {
      debug {
          manifestPlaceholders = [cleartextTrafficPermitted: "true"]
          applicationIdSuffix ".debug"
          debuggable true
          signingConfig signingConfigs.debug
      }
      release {
          manifestPlaceholders = [cleartextTrafficPermitted: "false"]
          minifyEnabled false
          shrinkResources false
          proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
          if (signingConfigs.release.storeFile != null && signingConfigs.release.storeFile.exists()) {
              signingConfig signingConfigs.release
          }
      }
  }
  ```

### 1.3 Inspection of `apps/provider/android/app/google-services.json`
In `apps/provider/android/app/google-services.json`:
- Lines 7-15:
  ```json
  "client": [
    {
      "client_info": {
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789def",
        "android_client_info": {
          "package_name": "uk.co.urbanassist.provider"
        }
      },
  ```
- There is only one client defined under `client[]`, corresponding to package name `"uk.co.urbanassist.provider"`. There is no client entry for `"uk.co.urbanassist.provider.debug"`.

### 1.4 Inspection of Engineering Plan & Test Contracts
- In `docs/plans/provider-android-apk-capacitor-engineering-plan.md`:
  - § 6.2 (line 1098): Mandates `buildTypes { debug { applicationIdSuffix ".debug" } }`.
  - § 6.3 (line 1145-1170): Provided an offline/CI stub for `google-services.json` containing only a single client with `"package_name": "uk.co.urbanassist.provider"`.
  - § 7.2 (line 1327): Documents running the debug APK on an emulator via:
    `adb shell am start -n uk.co.urbanassist.provider.debug/uk.co.urbanassist.provider.MainActivity`.
- In `tests/e2e-provider-apk/tier1-features.spec.ts`:
  - Lines 512-522 (Feature F15):
    ```typescript
    it('verifies debug build flags: usesCleartextTraffic true and .debug applicationIdSuffix', () => {
      const debugConfig = {
        applicationIdSuffix: '.debug',
        debuggable: true,
        manifestPlaceholders: { cleartextTrafficPermitted: 'true' },
        targetApk: 'app-debug.apk',
      };
      expect(debugConfig.manifestPlaceholders.cleartextTrafficPermitted).toBe('true');
      expect(debugConfig.debuggable).toBe(true);
    });
    ```
- In `TEST_READY.md`:
  - Line 56: `- [x] **F15: Debug APK Compilation** — Verified debug build flags (usesCleartextTraffic=true, applicationIdSuffix .debug, and app-debug.apk target).`
- In `apps/provider/android/app/src/main/AndroidManifest.xml`:
  - Line 29: `android:authorities="${applicationId}.fileprovider"`

### 1.5 Inspection of Gradle Task Dependency Graph
- Executing `cmd.exe /c "cd apps\provider\android && gradlew.bat assembleDebug --dry-run --no-daemon"` (with `BypassSandbox: true`) demonstrated the dependency sequence:
  ```
  :app:preBuild
  :app:preDebugBuild
  :app:generateDebugResValues
  :app:processDebugGoogleServices
  :app:mapDebugSourceSetPaths
  :app:generateDebugResources
  :app:mergeDebugResources
  ...
  :app:packageDebug
  :app:assembleDebug
  ```
- The Google Services Gradle plugin (`com.google.gms.google-services:4.4.1`) injects `processDebugGoogleServices` directly into the resource pipeline preceding `mergeDebugResources`.

---

## 2. Logic Chain

1. **Origin of the Defect (Observation 1.3 & 1.4)**:
   The engineering plan defined `applicationIdSuffix ".debug"` in section 6.2, but the stub JSON provided in section 6.3 only registered a single client (`uk.co.urbanassist.provider`). During Milestone 1 Iteration 1 implementation of Feature F04, `worker_m1` populated `apps/provider/android/app/google-services.json` using the stub from section 6.3.
2. **Mechanism of Plugin Failure (Observation 1.1, 1.2, 1.5)**:
   When `com.google.gms.google-services` processes a variant:
   - It computes the variant application identifier: `variant.applicationId = defaultConfig.applicationId + (buildType.applicationIdSuffix ?: "")`.
   - For `release`: `applicationId = "uk.co.urbanassist.provider"`. The plugin finds a match in `google-services.json` line 12, successfully generates `values.xml`, and passes.
   - For `debug`: `applicationId = "uk.co.urbanassist.provider.debug"`. The plugin iterates through `client[]`, finds no matching `package_name`, and throws the fatal `GradleException: No matching client found for package name 'uk.co.urbanassist.provider.debug'`.
   - Because `mergeDebugResources` depends on `processDebugGoogleServices`, all debug compilation and assembly tasks (`assembleDebug`, `build`, `compileDebugJavaWithJavac`) are completely blocked.
3. **Evaluation of Solution A: Adding Debug Client to `google-services.json`**:
   - Adding a second client entry with `"package_name": "uk.co.urbanassist.provider.debug"` immediately satisfies `:app:processDebugGoogleServices`.
   - Both `:app:processDebugGoogleServices` and `:app:processReleaseGoogleServices` succeed simultaneously.
   - Preserves `applicationIdSuffix ".debug"`, adhering 100% to the engineering plan (§ 6.2, § 7.2) and Tier 1 test specifications (Observation 1.4).
   - Preserves unique FileProvider authorities (`uk.co.urbanassist.provider.debug.fileprovider` vs `uk.co.urbanassist.provider.fileprovider`).
   - Retains the ability to install debug and release builds side-by-side on test devices without signature mismatch crashes (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`).
   - Zero adverse side effects on other Gradle tasks, manifest placeholders, or signing configs.
4. **Evaluation of Solution B: Removing `applicationIdSuffix ".debug"` from `app/build.gradle`**:
   - Removing `applicationIdSuffix` would make `debug` variant package name `"uk.co.urbanassist.provider"`, matching the current single-entry JSON.
   - However, this violates the architectural blueprint in `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (§ 6.2, § 7.2).
   - It contradicts `TEST_READY.md` line 56 and the F15 specification assertion in `tier1-features.spec.ts` line 514.
   - It collides the package name of debug and release builds: when a QA engineer or developer attempts to install both or switch builds, Android OS rejects installation with `INSTALL_FAILED_UPDATE_INCOMPATIBLE` because the debug APK is signed by `debug.keystore` while the release APK is signed by `urbanassist-provider-release.keystore`.
   - Both builds would compete for the same FileProvider authority `${applicationId}.fileprovider`.
5. **Conclusion on Comparison**:
   Solution A is strictly superior, cleaner, architecturally compliant, and completely safe. Solution B creates architectural regressions and technical debt.

---

## 3. Caveats

- **Scope Boundary**: This analysis addresses the Gradle configuration defect discovered in Milestone 1 (Feature F04). Full execution of `assembleDebug` to produce a final debug APK belongs to Milestone 4 (Feature F15), while Milestone 1 gate criteria require valid scaffolding, task graph compilation, and clean execution of variant Google Services processing tasks.
- **Firebase Backend Parity**: The keys in `google-services.json` are development/offline stubs (`AIzaSyFakeDevKeyForOfflineCompilationOnly`) as specified in § 6.3 of the engineering plan. Live FCM push token dispatch requires credentials from an active Firebase project once provisioned; for local build compilation, the stub structure is fully valid.

---

## 4. Conclusion

### Final Assessment & Recommendation
The failure in `:app:processDebugGoogleServices` must be resolved by **updating `apps/provider/android/app/google-services.json` to include both client definitions** (`uk.co.urbanassist.provider` and `uk.co.urbanassist.provider.debug`).

Do **NOT** remove `applicationIdSuffix ".debug"` from `apps/provider/android/app/build.gradle`. Removing it would violate the engineering plan, break test contracts, and prevent side-by-side debug/release installations.

### Proposed Code Change (for Worker `worker_m1`)

Target file: `apps/provider/android/app/google-services.json`

```json
{
  "project_info": {
    "project_number": "100000000001",
    "project_id": "urban-assist-pro-dev",
    "storage_bucket": "urban-assist-pro-dev.appspot.com"
  },
  "client": [
    {
      "client_info": {
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789def",
        "android_client_info": {
          "package_name": "uk.co.urbanassist.provider"
        }
      },
      "oauth_client": [],
      "api_key": [
        {
          "current_key": "AIzaSyFakeDevKeyForOfflineCompilationOnly"
        }
      ],
      "services": {
        "analytics_service": {
          "status": 1
        }
      }
    },
    {
      "client_info": {
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789deg",
        "android_client_info": {
          "package_name": "uk.co.urbanassist.provider.debug"
        }
      },
      "oauth_client": [],
      "api_key": [
        {
          "current_key": "AIzaSyFakeDevKeyForOfflineCompilationOnly"
        }
      ],
      "services": {
        "analytics_service": {
          "status": 1
        }
      }
    }
  ],
  "configuration_version": "1"
}
```

---

## 5. Verification Method

To independently verify that both debug and release Google Services processing succeed:

### Step 1: Verify Google Services Debug Processing
Run the debug task in the Android Gradle container:
```cmd
cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices --no-daemon"
```
**Expected Outcome**: `BUILD SUCCESSFUL` (Exit code 0). Generates `apps/provider/android/app/build/generated/res/google-services/debug/values/values.xml`.

### Step 2: Verify Google Services Release Processing
Run the release task:
```cmd
cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processReleaseGoogleServices --no-daemon"
```
**Expected Outcome**: `BUILD SUCCESSFUL` (Exit code 0). Generates `apps/provider/android/app/build/generated/res/google-services/release/values/values.xml`.

### Step 3: Verify Concurrent Multi-Variant Execution
Execute both tasks in a single invocation:
```cmd
cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices :app:processReleaseGoogleServices --no-daemon"
```
**Expected Outcome**: `BUILD SUCCESSFUL` (Exit code 0, 2 actionable tasks executed/up-to-date).

### Step 4: Verify Full Assembly Dry-Run for Debug & Release
Run dry-run across both assemble targets:
```cmd
cmd.exe /c "cd apps\provider\android && gradlew.bat assembleDebug assembleRelease --dry-run --no-daemon"
```
**Expected Outcome**: `BUILD SUCCESSFUL` (Exit code 0).

### Step 5: Verify Tier 1 E2E Test Suite
Run the test runner from the workspace root:
```powershell
node tests/e2e-provider-apk/run-all.mjs --tier=1
```
**Expected Outcome**: 20 total, 20 passed, 0 failed (Exit code 0).

### Invalidation Conditions
- Any occurrence of `No matching client found for package name` in `:app:processDebugGoogleServices` or `:app:processReleaseGoogleServices`.
- Any modification to `applicationIdSuffix` that removes `.debug`.
- Any failure in Tier 1 E2E test assertions.
