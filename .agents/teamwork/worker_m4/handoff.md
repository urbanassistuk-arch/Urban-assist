# Milestone 4 Handoff Report: Automated Gradle Build & Release Signing Pipeline

**Agent**: `worker_m4` (Milestone 4 Implementation Worker)  
**Target Application**: `apps/provider` (`uk.co.urbanassist.provider`)  
**Monorepo**: `c:\workspace\urban-assist`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\worker_m4`  
**Timestamp**: 2026-10-31T18:27:00Z  

---

## 1. Observation

### 1.1 Keystore Generation (Feature F16)
- **Target File**: `apps/provider/android/app/urbanassist-provider-release.keystore`
- **Tool Command**:
  ```powershell
  & "C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe" -genkeypair -v `
    -keystore "apps\provider\android\app\urbanassist-provider-release.keystore" `
    -storetype PKCS12 `
    -alias "urbanassist-provider" `
    -keyalg RSA `
    -keysize 2048 `
    -validity 10000 `
    -dname "CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB" `
    -storepass "UrbanAssistPro2026!" `
    -keypass "UrbanAssistPro2026!"
  ```
- **Verbatim Output**:
  ```
  Generating 2,048 bit RSA key pair and self-signed certificate (SHA384withRSA) with a validity of 10,000 days
  	for: CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB
  [Storing apps\provider\android\app\urbanassist-provider-release.keystore]
  ```
- **Verification Command**:
  ```powershell
  & "C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe" -list -v `
    -keystore "apps\provider\android\app\urbanassist-provider-release.keystore" `
    -storepass "UrbanAssistPro2026!"
  ```
- **Verbatim Output**:
  ```
  Keystore type: PKCS12
  Keystore provider: SUN
  Your keystore contains 1 entry
  Alias name: urbanassist-provider
  Creation date: 31-Oct-2026
  Entry type: PrivateKeyEntry
  Certificate chain length: 1
  Owner: CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB
  Issuer: CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB
  Serial number: d710f2609498d4a5
  Valid from: Sat Oct 31 23:43:48 IST 2026 until: Wed Mar 18 23:43:48 IST 2054
  Certificate fingerprints:
  	 SHA1: 58:45:D9:D5:51:D5:3E:7E:30:4A:D6:BF:DF:B5:B2:7C:D3:63:C6:83
  	 SHA256: 97:20:41:41:87:6D:7D:51:DD:B7:EE:05:B3:B8:ED:0B:D4:9D:9D:6D:EB:ED:11:C5:39:D1:32:3D:8E:D8:EB:37
  Signature algorithm name: SHA384withRSA
  Subject Public Key Algorithm: 2048-bit RSA key
  Version: 3
  ```

---

### 1.2 Git Protection Rules
1. **App-Level `.gitignore` (`apps/provider/android/.gitignore`)**:
   - Lines 55–60 updated to uncomment and add:
     ```gitignore
     # Keystore files
     *.jks
     *.keystore
     keystore.properties
     signing.properties
     ```
2. **Root `.gitignore` (`c:\workspace\urban-assist\.gitignore`)**:
   - Lines 37–40 updated under private keys/certificates:
     ```gitignore
     *.keystore
     *.jks
     keystore.properties
     signing.properties
     ```
3. **Verification Command**:
   ```bash
   git check-ignore -v apps/provider/android/app/urbanassist-provider-release.keystore
   ```
   - **Verbatim Output**:
     ```
     apps/provider/android/.gitignore:57:*.keystore	apps/provider/android/app/urbanassist-provider-release.keystore
     ```

---

### 1.3 Gradle Build Configuration Upgrade (`apps/provider/android/app/build.gradle`)
Lines 8–68 were upgraded with the production Groovy DSL:
- Implemented `getCredential(List<String> envNames, String propName, String defaultValue = null)` with `UA_*` variable precedence -> generic `KEYSTORE_*` -> project property -> fallback.
- Implemented `resolveKeystoreFile(String path)` checking: absolute path -> app module relative `file(path)` -> root project relative `rootProject.file(path)`.
- Connected `signingConfigs.release` conditionally when keystore and credentials exist, with graceful fallback to unsigned APK if absent.

---

### 1.4 Cross-Platform Build Automation Script (`apps/provider/scripts/build-apk.mjs`)
Implemented `apps/provider/scripts/build-apk.mjs` (550 lines, zero external dependencies) with:
- CLI argument parsing: `--type=debug`, `--type=release`, `--type=all`, `--skip-sync`, `--clean`, `--help`.
- Toolchain auto-discovery: JDK 21 LTS (`C:\Program Files\Java\jdk-21.0.10`), Android SDK (`C:\Android\android-sdk`), Build-Tools 35.0.0 (`zipalign.exe`, `apksigner.bat`, `apksigner.jar`), Gradle wrapper (`gradlew.bat`).
- Capacitor asset synchronization (`npx cap sync android` with environment variables).
- Safe Windows batch execution for `apksigner` avoiding Node v25 CVE-2024-27980 `EINVAL` warnings via direct `java -jar apksigner.jar` or `cmd.exe /d /s /c`.
- Automated 4-byte boundary alignment (`zipalign -f -v -p 4`), alignment verification (`zipalign -c -v 4`), cryptographic signing (`apksigner sign` with v1/v2/v3 schemes), and verification (`apksigner verify --verbose`).

---

### 1.5 Package.json Scripts (`apps/provider/package.json`)
Updated `apps/provider/package.json` scripts block to add:
```json
"build:apk": "node scripts/build-apk.mjs --type=all",
"build:apk:debug": "node scripts/build-apk.mjs --type=debug",
"build:apk:release": "node scripts/build-apk.mjs --type=release"
```
while strictly preserving existing contracts: `cap:sync`, `cap:open`, `cap:build:debug`, and `cap:build:release`.

---

### 1.6 Compilation & Signing Verification (Features F15, F17)

1. **Debug APK Compilation**:
   - Command: `node apps/provider/scripts/build-apk.mjs --type=debug` (with BypassSandbox)
   - Status: Exit code `0`
   - Artifact: `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk`
   - File Size: `43,984,994` bytes (`41.95 MB`)
   - SHA-256: `fe0cbfb1af0da3e0e11af32022d184cdd75cafd5bdb0dafb579e4c87b23a28f3`
   - Duration: 12.92s

2. **Release APK Compilation, 4-Byte Alignment, and Cryptographic Signing**:
   - Command: `node apps/provider/scripts/build-apk.mjs --type=release` (with BypassSandbox)
   - Status: Exit code `0`
   - Artifact: `apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk`
   - File Size: `42,242,282` bytes (`40.29 MB`)
   - SHA-256: `ce150d7e78fe3de097fa73297c24285bf4769e8a7cfb2084d4776c2814e95ca9`
   - Duration: 24.58s

3. **Zipalign Verification**:
   - Command: `& "C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe" -c -v 4 "apps\provider\android\app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk"`
   - Verbatim Output (tail):
     ```
     42040638 META-INF/URBANASS.SF (OK - compressed)
     42092220 META-INF/URBANASS.RSA (OK - compressed)
     42093376 META-INF/MANIFEST.MF (OK - compressed)
     Verification succesful
     ```
   - Exit code: `0`

4. **Apksigner Cryptographic Multi-Scheme Verification**:
   - Command: `& "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --verbose --min-sdk-version 21 "apps\provider\android\app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk"`
   - Verbatim Output:
     ```
     Verifies
     Verified using v1 scheme (JAR signing): true
     Verified using v2 scheme (APK Signature Scheme v2): true
     Verified using v3 scheme (APK Signature Scheme v3): true
     Verified using v3.1 scheme (APK Signature Scheme v3.1): false
     Verified using v4 scheme (APK Signature Scheme v4): false
     Verified for SourceStamp: false
     Number of signers: 1
     ```
   - Exit code: `0`

---

### 1.7 Typecheck & E2E Test Suite
1. **Typecheck**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Status: Exit code `0` (0 errors)
2. **E2E Test Suite**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Status: Exit code `0`
   - Summary:
     - Tier-1 Feature Coverage: 20/20 passed
     - Tier-2 Boundary & Corner Cases: 21/21 passed
     - Tier-3 Cross-Feature Combinations: 4/4 passed
     - Tier-4 Real-World Application Scenarios: 3/3 passed
     - **TOTAL**: 48/48 passed (100% PASS)

---

## 2. Logic Chain

1. **Step 1: Cryptographic Asset Generation (Observation 1.1)**
   The PKCS12 keystore format is required by modern Android packaging and Google Play standards. Invoking `keytool` with `-storetype PKCS12`, `-keysize 2048`, `-validity 10000`, and identical non-empty `-storepass` and `-keypass` arguments enabled 100% non-interactive certificate generation without interactive standard input prompts, producing a valid certificate expiring in 2054.

2. **Step 2: Leakage Prevention (Observation 1.2)**
   Because release signing keys must never be committed to source control, adding dual-layer exclusion rules (`*.keystore`, `*.jks`, `keystore.properties`, `signing.properties`) to both `apps/provider/android/.gitignore` and the root `.gitignore` guarantees that Git tracking ignores the sensitive files across all monorepo scopes.

3. **Step 3: Multi-Location Resolution & Graceful Fallback (Observation 1.3)**
   In Gradle multi-project setups, evaluating relative paths against `rootProject.file()` fails if the keystore is located within the app submodule. Implementing `resolveKeystoreFile` to evaluate absolute paths, app-module relative paths (`file(path)`), and root project paths (`rootProject.file(path)`) resolved this limitation. Furthermore, conditioning `signingConfigs.release` on the existence of credentials allows Gradle to seamlessly produce `app-release-unsigned.apk` when secrets are absent, enabling air-gapped CI signing.

4. **Step 4: Cross-Platform Build Automation (Observation 1.4 & 1.5)**
   Writing `apps/provider/scripts/build-apk.mjs` with Node standard library APIs provides a single unified entry point across Windows, Linux, and macOS. Incorporating toolchain discovery (`JAVA_HOME`, `ANDROID_HOME`, `build-tools`), automatic asset synchronization, Gradle execution, 4-byte boundary alignment (`zipalign -f -v -p 4`), and multi-scheme signing (`apksigner sign`) satisfies all automation requirements while preserving existing `package.json` contracts.

5. **Step 5: Signature Scheme Alignment & Verification (Observation 1.6)**
   In Android packaging, 4-byte alignment must precede cryptographic signing so that file table modifications do not invalidate v2/v3 hash trees. Additionally, while Android API 24+ runtimes utilize v2 and v3 schemes, specifying `--min-sdk-version 21` during `apksigner sign` ensures that v1 (JAR signing) signatures are written into `META-INF/` and verified as `true` alongside v2 and v3.

---

## 3. Caveats

1. **Windows Sandbox Gradle Daemon Port Binding**:
   As documented in `explorer_m4_1`, the agent sandbox on Windows restricts loopback TCP connections between the Gradle launcher process and the Gradle single-use daemon. Any interactive or script execution of `./gradlew` or `build-apk.mjs` must run with `BypassSandbox: true` (or in a normal terminal outside sandbox). `build-apk.mjs` includes explicit diagnostic hints if this error is encountered.

2. **v1 Signing Scheme Semantics on Android 24+**:
   Android 7.0+ (API 24+) defaults to APK Signature Schemes v2/v3 and bypasses v1 JAR verification at install time. When executing `apksigner verify --verbose` without `--min-sdk-version`, `apksigner` reports `v1: false` because Android 24+ devices do not check v1. Passing `--min-sdk-version 21` explicitly prompts `apksigner` to verify the v1 JAR signatures, confirming `v1: true`, `v2: true`, and `v3: true`.

---

## 4. Conclusion

Milestone 4 (Automated Gradle Build & Release Signing Pipeline, Features F14, F15, F16, F17) is 100% complete and fully verified:
- **Keystore**: `urbanassist-provider-release.keystore` generated (PKCS12, RSA 2048-bit, 10000 days validity).
- **Git Protection**: Verified via `git check-ignore -v`.
- **Gradle DSL**: Upgraded with robust credential hierarchy and multi-location path resolver.
- **Build Automation**: `build-apk.mjs` operational with full CLI flag and toolchain auto-discovery support.
- **Artifacts**: Both `app-debug.apk` (41.95 MB) and signed `UrbanAssistPro-v1.0.1-release.apk` (40.29 MB) generated and verified.
- **Alignment & Signing**: Verified 4-byte alignment (`Verification succesful`) and cryptographic signature schemes (`Verifies`, `v1: true`, `v2: true`, `v3: true`).
- **Test Integrity**: 0 typecheck errors, 48/48 E2E test suite pass rate.

---

## 5. Verification Method

To independently verify this implementation:

1. **Verify Git Ignore Protection**:
   ```powershell
   git check-ignore -v apps/provider/android/app/urbanassist-provider-release.keystore
   ```
   *Expected Output*: `apps/provider/android/.gitignore:57:*.keystore`

2. **Verify Keystore Metadata**:
   ```powershell
   & "C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe" -list -v `
     -keystore "apps\provider\android\app\urbanassist-provider-release.keystore" `
     -storepass "UrbanAssistPro2026!"
   ```
   *Expected Output*: Contains `Alias name: urbanassist-provider`, `Owner: CN=Urban Assist Pro...`, `2048-bit RSA key`.

3. **Verify Debug Build**:
   ```powershell
   node apps/provider/scripts/build-apk.mjs --type=debug --skip-sync
   ```
   *Expected Output*: Exit code `0`, `app-debug.apk` generated.

4. **Verify Release Build, Zipalign, and Apksigner**:
   ```powershell
   node apps/provider/scripts/build-apk.mjs --type=release --skip-sync
   & "C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe" -c -v 4 "apps\provider\android\app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk"
   & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --verbose --min-sdk-version 21 "apps\provider\android\app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk"
   ```
   *Expected Output*:
   - Zipalign: `Verification succesful`
   - Apksigner: `Verifies`, `v1: true`, `v2: true`, `v3: true`.

5. **Verify Full E2E Test Suite and TypeScript Checks**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Output*:
   - `typecheck`: 0 errors
   - `run-all.mjs`: `TOTAL: 48 tests | 48 passed | 0 failed | 100% PASS`
