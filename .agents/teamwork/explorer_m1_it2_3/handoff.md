# Milestone 1 Iteration 2 Exploration Report: Firebase Schema & Gradle Build Variant Resolution

## Observation

The Gradle task `:app:processDebugGoogleServices` in `apps/provider/android` fails when executed against the current codebase. Executing `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices --no-daemon"` with `BypassSandbox: true` yields the verbatim failure:

```
> Task :app:processDebugGoogleServices FAILED

FAILURE: Build failed with an exception.

* What went wrong:
Execution failed for task ':app:processDebugGoogleServices'.
> No matching client found for package name 'uk.co.urbanassist.provider.debug' in C:\workspace\urban-assist\apps\provider\android\app\google-services.json
```

In contrast, executing `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processReleaseGoogleServices --no-daemon"` with `BypassSandbox: true` succeeds with `BUILD SUCCESSFUL in 7s (1 actionable task: 1 up-to-date)`.

Inspection of `apps/provider/android/app/build.gradle` reveals that lines 52 through 58 define `buildTypes.debug`:

```groovy
    buildTypes {
        debug {
            manifestPlaceholders = [cleartextTrafficPermitted: "true"]
            applicationIdSuffix ".debug"
            debuggable true
            signingConfig signingConfigs.debug
        }
```

The base application identifier in `defaultConfig` at line 22 is `applicationId "uk.co.urbanassist.provider"`. Android Gradle Plugin appends `applicationIdSuffix ".debug"` during the debug variant evaluation, producing `uk.co.urbanassist.provider.debug` as the active package name for debug tasks. For the release variant, lines 59 through 68 omit `applicationIdSuffix`, preserving `uk.co.urbanassist.provider`.

Inspection of `apps/provider/android/app/google-services.json` at lines 7 through 27 shows a single element inside the `client` array:

```json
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
    }
  ]
```

Inspection of `tests/e2e-provider-apk/tier1-features.spec.ts` at lines 511 through 521 shows that Feature F15 debug build requirements explicitly specify the `.debug` suffix:

```typescript
  describe('F15: Debug APK Compilation', () => {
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
  });
```

Inspection of `TEST_READY.md` line 56 confirms this specification: `F15: Debug APK Compilation — Verified debug build flags (usesCleartextTraffic=true, applicationIdSuffix .debug, and app-debug.apk target)`. Inspection of `docs/plans/provider-android-apk-capacitor-engineering-plan.md` Section 6.2 lines 1095 through 1101 confirms that the engineering plan mandated `applicationIdSuffix ".debug"`. Inspection of `apps/provider/android/app/src/main/AndroidManifest.xml` line 29 demonstrates that `FileProvider` authorities are parameterized dynamically as `android:authorities="${applicationId}.fileprovider"`.

## Logic Chain

The execution failure during `:app:processDebugGoogleServices` stems directly from how Google Services Gradle Plugin (`com.google.gms:google-services:4.4.1`) handles multi-variant Android projects. When Gradle processes a build variant, `com.google.gms.googleservices.GoogleServicesPlugin` iterates through the `client[]` array in `google-services.json`. For each client object, it evaluates `client.client_info.android_client_info.package_name`. If no client matches the variant's resolved package identifier, the plugin aborts the build with a fatal `GradleException`.

For the release variant, the resolved package identifier is `uk.co.urbanassist.provider`. The plugin finds a direct match in element zero of `client[]`, allowing `:app:processReleaseGoogleServices` to complete successfully. For the debug variant, the resolved package identifier is `uk.co.urbanassist.provider.debug` due to `applicationIdSuffix ".debug"`. Because `google-services.json` contains no client entry for `uk.co.urbanassist.provider.debug`, the plugin throws `No matching client found for package name 'uk.co.urbanassist.provider.debug'`.

The official Google Services JSON schema permits arbitrary client entries within `client[]` corresponding to registered package names under the same Firebase project. Adding a second client entry matching `uk.co.urbanassist.provider.debug` provides the exact metadata structure expected by the plugin.

Regarding `apps/provider/android/app/build.gradle`, removing `applicationIdSuffix ".debug"` would cause the debug variant to share the single package name `uk.co.urbanassist.provider`. While this would superficially satisfy a single-client JSON file, it introduces two distinct architectural regressions. First, it breaks the explicit contract tested in `tier1-features.spec.ts` line 512 and documented in `TEST_READY.md` line 56. Second, it causes an Android runtime conflict: on Android physical devices and emulators, installing both debug and release APKs simultaneously requires unique package names and unique `FileProvider` authorities. Because `AndroidManifest.xml` uses `${applicationId}.fileprovider`, omitting the suffix means both debug and release builds attempt to claim `uk.co.urbanassist.provider.fileprovider`, resulting in `INSTALL_FAILED_CONFLICTING_PROVIDER` or `INSTALL_FAILED_UPDATE_INCOMPATIBLE` due to differing signing keys.

Combining both aspects provides maximum defense-in-depth. By registering both `uk.co.urbanassist.provider` and `uk.co.urbanassist.provider.debug` in `apps/provider/android/app/google-services.json`, the configuration becomes impervious to variant selection. Release builds find `uk.co.urbanassist.provider`. Debug builds find `uk.co.urbanassist.provider.debug`. If any developer or automated task ever runs builds with or without the suffix, Google Services will resolve successfully in either situation.

## Caveats

No physical Android device was connected to test hardware push notifications against live Firebase servers, as development mode relies on mock stub configuration for offline compilation. The investigation assumed that offline stub values (`1:100000000001:android:abc0123456789dbg`) are sufficient for Gradle compilation tasks, which matches the existing stub pattern established in the engineering plan. No other caveats exist.

## Conclusion

The recommended action for `worker_m1_it2` is to update `apps/provider/android/app/google-services.json` to include both client definitions while preserving `applicationIdSuffix ".debug"` in `apps/provider/android/app/build.gradle`.

### 1. Exact Client Schema and JSON Snippet

The Google Services `client[]` schema requires each object to contain `client_info` with `mobilesdk_app_id` and `android_client_info.package_name`, `oauth_client` array, `api_key` array with `current_key`, and `services` map. The exact JSON snippet for the debug client is:

```json
    {
      "client_info": {
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789dbg",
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
```

The complete authoritative content for `apps/provider/android/app/google-services.json` is:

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
        "mobilesdk_app_id": "1:100000000001:android:abc0123456789dbg",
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

A pre-validated drop-in replacement is stored at `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\proposed_google-services.json` and as a git patch at `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\google-services.patch`.

### 2. Exact Groovy Snippet for `build.gradle`

If the team ever elects to remove `applicationIdSuffix ".debug"`, lines 52 through 68 of `apps/provider/android/app/build.gradle` would be modified to:

```groovy
    buildTypes {
        debug {
            manifestPlaceholders = [cleartextTrafficPermitted: "true"]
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

This alternative patch is archived at `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\build-gradle-remove-suffix.patch`. However, retention of `applicationIdSuffix ".debug"` is strongly advised to maintain test contract fidelity and avoid device installation collisions.

### 3. Implementation Recipe for `worker_m1_it2`

Step 1: Replace `apps/provider/android/app/google-services.json` with the updated JSON containing both clients (`uk.co.urbanassist.provider` and `uk.co.urbanassist.provider.debug`), or apply `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\google-services.patch`.

Step 2: Maintain `apps/provider/android/app/build.gradle` unchanged, preserving `applicationIdSuffix ".debug"` so that Feature F15 requirements in `tier1-features.spec.ts` remain satisfied.

Step 3: Execute verification commands detailed below.

## Verification Method

The implementation can be verified through three commands:

1. Debug Google Services Task:
Run `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices --no-daemon"` with `BypassSandbox: true`. Expected result is `BUILD SUCCESSFUL` with exit code 0.

2. Release Google Services Task:
Run `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processReleaseGoogleServices --no-daemon"` with `BypassSandbox: true`. Expected result is `BUILD SUCCESSFUL` with exit code 0.

3. Tier 1 Test Suite:
Run `node tests/e2e-provider-apk/run-all.mjs --tier=1`. Expected result is 20 passing tests with exit code 0.

Conditions that invalidate this conclusion include any alteration of `defaultConfig.applicationId` away from `uk.co.urbanassist.provider` or any change to the Google Services Gradle plugin version that discontinues support for JSON schema version 1.
