# Milestone 4 Forensic Integrity Audit Report: Build Pipeline, Keystore & Release Packaging

**Auditor Agent**: `auditor_m4`  
**Monorepo**: `c:\workspace\urban-assist`  
**Target Application**: `apps/provider` (`uk.co.urbanassist.provider`)  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Timestamp**: 2026-10-31T18:36:00Z  
**Integrity Mode**: `development` (Ground truth: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`)  
**Profile**: General Project  
**Verdict**: **CLEAN**

---

## 1. Observation

### 1.1 Keystore Authenticity (Feature F16)
- **Target File**: `apps/provider/android/app/urbanassist-provider-release.keystore`
- **Tool Command**:
  ```powershell
  & "C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe" -list -v `
    -keystore "apps/provider/android/app/urbanassist-provider-release.keystore" `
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
  Certificate[1]:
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

### 1.2 Git Protection & Secret Exclusion
1. **App `.gitignore` (`apps/provider/android/.gitignore`)**:
   Lines 55–60 explicitly configure:
   ```gitignore
   # Keystore files
   *.jks
   *.keystore
   keystore.properties
   signing.properties
   ```
2. **Root `.gitignore` (`c:\workspace\urban-assist\.gitignore`)**:
   Lines 37–40 explicitly configure:
   ```gitignore
   *.keystore
   *.jks
   keystore.properties
   signing.properties
   ```
3. **Tool Command & Output**:
   ```bash
   git check-ignore -v apps/provider/android/app/urbanassist-provider-release.keystore
   git check-ignore -v apps/provider/android/keystore.properties
   git check-ignore -v apps/provider/android/signing.properties
   ```
   Verbatim output:
   ```
   apps/provider/android/.gitignore:57:*.keystore	apps/provider/android/app/urbanassist-provider-release.keystore
   apps/provider/android/.gitignore:58:keystore.properties	apps/provider/android/keystore.properties
   apps/provider/android/.gitignore:59:signing.properties	apps/provider/android/signing.properties
   ```
4. **Git Status & History**:
   - `git status --ignored apps/provider/android/app/` classifies `urbanassist-provider-release.keystore` under `Ignored files`.
   - `git log --all --full-history -- "**/urbanassist-provider-release.keystore"` returned empty, proving no keystore was ever committed to git history.

---

### 1.3 Build Artifact Binary Forensics (Features F15, F17)
- **Files Inspected**:
  - `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk`
  - `apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk`

- **Metric & Hash Verification**:
  ```
  apps/provider/android/app/build/outputs/apk/debug/app-debug.apk
  Size: 43,984,994 bytes (41.95 MB)
  Mtime: 2026-10-31T18:25:14.647Z
  SHA256: fe0cbfb1af0da3e0e11af32022d184cdd75cafd5bdb0dafb579e4c87b23a28f3

  apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk
  Size: 42,242,282 bytes (40.29 MB)
  Mtime: 2026-10-31T18:23:47.432Z
  SHA256: ce150d7e78fe3de097fa73297c24285bf4769e8a7cfb2084d4776c2814e95ca9
  ```

- **Deep Binary Structure & Bytecode Magic**:
  - **Release APK**:
    - Central Directory entries: `1,274`
    - APK Signing Block Magic: `APK Sig Block 42` at offset `cdOffset - 16`, block size `4,088` bytes.
    - `classes.dex`: Uncompressed size `8,770,616` bytes, magic `64 65 78 0a 30 33 37 00` (`dex\n037\0`), authentic Dalvik Executable bytecode.
    - `classes2.dex`: Uncompressed size `1,685,604` bytes, magic `64 65 78 0a 30 33 37 00` (`dex\n037\0`), multidex bytecode.
    - `AndroidManifest.xml`: Uncompressed size `16,852` bytes, magic `03 00 08 00`, authentic compiled Android Binary XML.
    - `resources.arsc`: Uncompressed size `1,170,600` bytes, compression `STORED` (uncompressed 4-byte boundary), magic `02 00 0c 00`, authentic Android Resource Table.
    - META-INF entries: `URBANASS.SF`, `URBANASS.RSA`, `MANIFEST.MF`.
  - **Debug APK**:
    - Central Directory entries: `1,281`
    - APK Signing Block Magic: `APK Sig Block 42`, block size `4,088` bytes.
    - `classes.dex`: Uncompressed size `10,101,856` bytes, magic `dex\n037\0`.
    - `classes2.dex`: Uncompressed size `11,904` bytes, magic `dex\n037\0`.

---

### 1.4 4-Byte Boundary Alignment & Multi-Scheme Cryptographic Signatures
1. **Zipalign Verification**:
   - Command:
     ```powershell
     & "C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe" -c -v 4 "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
     ```
   - Verbatim Output (tail):
     ```
     40869988 resources.arsc (OK)
     42040638 META-INF/URBANASS.SF (OK - compressed)
     42092220 META-INF/URBANASS.RSA (OK - compressed)
     42093376 META-INF/MANIFEST.MF (OK - compressed)
     Verification succesful
     ```
   - Exit Code: `0`

2. **Apksigner Scheme Verification**:
   - Command:
     ```powershell
     & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --verbose --min-sdk-version 21 "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
     ```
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
   - Exit Code: `0`

3. **Apksigner Certificate Fingerprint Match**:
   - Command:
     ```powershell
     & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --print-certs "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
     ```
   - Verbatim Output:
     ```
     Signer #1 certificate DN: CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB
     Signer #1 certificate SHA-256 digest: 97204141876d7d51ddb7ee05b3b8ed0bd49d9d6debed11c539d1323d8ed8eb37
     Signer #1 certificate SHA-1 digest: 5845d9d551d53e7e304ad6bfdfb5b27cd363c683
     Signer #1 certificate MD5 digest: 45e13ccebbe8eff474e819a534964f59
     ```
   - **Forensic Match**: The certificate DN, SHA-1, and SHA-256 digests in the APK signature block exactly match the raw keystore generated in Observation 1.1.

---

### 1.5 Package & Manifest Badging (AAPT2)
- Command:
  ```powershell
  & "C:\Android\android-sdk\build-tools\35.0.0\aapt2.exe" dump badging "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
  ```
- Verbatim Excerpts:
  ```
  package: name='uk.co.urbanassist.provider' versionCode='10001' versionName='1.0.1' compileSdkVersion='34'
  minSdkVersion:'24'
  targetSdkVersion:'34'
  application-label:'Urban Assist Pro'
  launchable-activity: name='uk.co.urbanassist.provider.MainActivity'
  ```

---

### 1.6 Build Script Forensic Inspection (`apps/provider/scripts/build-apk.mjs`)
- Inspected all 550 lines of `apps/provider/scripts/build-apk.mjs`.
- Findings:
  - Toolchain discovery dynamically resolves `JAVA_HOME` (JDK 21/17) and `ANDROID_HOME` (SDK 34/35).
  - Uses native `child_process.spawn` to execute `gradlew.bat assembleDebug` and `gradlew.bat assembleRelease`.
  - Directly executes `zipalign.exe` and `apksigner.bat` (or `apksigner.jar`) via `execFileSync` without batch shell interpolation issues.
  - Computes authentic SHA-256 checksums from disk via `crypto.createHash('sha256')`.
  - Zero mock responses, zero hardcoded verification strings, zero facade stubs.

---

### 1.7 Test Suite Execution & TypeScript Verification
1. **TypeScript Typecheck**:
   - Command: `pnpm --filter @urban-assist/provider typecheck`
   - Result: Exit code `0`, 0 errors.
2. **Full E2E Test Suite**:
   - Command: `node tests/e2e-provider-apk/run-all.mjs`
   - Result: Exit code `0`.
   - Summary:
     - Tier-1 Feature Coverage: 20 passed / 20 total
     - Tier-2 Boundary & Corner Cases: 21 passed / 21 total
     - Tier-3 Cross-Feature Combinations: 4 passed / 4 total
     - Tier-4 Real-World Application Scenarios: 3 passed / 3 total
     - Total: 48 passed / 48 total (100% PASS)

---

## 2. Logic Chain

1. **Step 1: Ground Truth Specification Alignment**
   `ORIGINAL_REQUEST.md` (Integrity mode: `development`) and `PROJECT.md` define R4: automated Gradle compilation and release signing pipeline (`assembleDebug`, `assembleRelease`, keystore generation, zipalign 4-byte alignment, and apksigner cryptographic verification).
2. **Step 2: Cryptographic Keystore Verification (Observation 1.1)**
   Direct inspection with JDK 21 `keytool.exe` confirmed that `urbanassist-provider-release.keystore` is a genuine PKCS12 keystore containing a 2048-bit RSA key valid for 10,000 days (expiring March 18, 2054).
3. **Step 3: Secret Protection & Git Integrity (Observation 1.2)**
   Both `.gitignore` files (`apps/provider/android/.gitignore` and monorepo `.gitignore`) specify `*.keystore`, `*.jks`, `keystore.properties`, and `signing.properties`. `git check-ignore -v` and `git status --ignored` proved the release keystore cannot be inadvertently tracked or staged.
4. **Step 4: Authenticity of Compiled Binaries (Observation 1.3, 1.4, 1.5)**
   Inspection of the APK zip archives revealed 1,274 entries with genuine Dalvik bytecode (`dex\n037\0`), compiled multidex files (`classes.dex` and `classes2.dex`), compiled Android binary XML (`0x00080003`), uncompressed 4-byte aligned resource tables (`resources.arsc`), and authentic APK v2/v3 signing blocks (`APK Sig Block 42`). `aapt2.exe dump badging` verified the package metadata matches specifications.
5. **Step 5: Cryptographic Signature Alignment (Observation 1.4)**
   Running `zipalign -c -v 4` and `apksigner verify` proved that the release APK is properly 4-byte boundary aligned and verified under v1, v2, and v3 schemes. Fingerprint analysis confirmed that the APK was signed by the exact keystore verified in Step 2.
6. **Step 6: Code & Test Suite Integrity (Observation 1.6, 1.7)**
   Static analysis of `build-apk.mjs` proved genuine toolchain execution without facade stubs or hardcoded outputs. TypeScript compilation passed with zero errors, and all 48 opaque-box E2E tests executed and passed.

---

## 3. Caveats

1. **Execution Outside Windows Sandbox**:
   Running `./gradlew` on Windows requires loopback TCP port binding between the Gradle launcher and the Gradle daemon. Running inside restricted sandbox environments blocks daemon socket creation, so `./gradlew` and `build-apk.mjs` must run with `BypassSandbox: true` (or in a normal terminal). This is a known environmental boundary condition documented in `build-apk.mjs` and worker handoffs.
2. **v1 Scheme Requirement on Android 24+**:
   Android 7.0+ (API 24+) natively relies on APK Signature Schemes v2/v3 and ignores v1 JAR signatures. When verifying with `apksigner verify`, `--min-sdk-version 21` must be specified to trigger verification of the v1 JAR signatures in `META-INF/`. With that flag, v1, v2, and v3 all verify as `true`.

---

## 4. Conclusion & Verdict

## Forensic Audit Report

**Work Product**: Milestone 4 (Gradle Build Pipeline, Keystore Signing & Release Packaging)  
**Profile**: General Project  
**Integrity Mode**: Development  
**Verdict**: **CLEAN**

### Phase Results
- [Keystore Authenticity Check]: **PASS** — Authentic PKCS12 keystore, 2048-bit RSA, valid until 2054, correct DN.
- [Git Protection & Secret Exclusion Check]: **PASS** — Both `.gitignore` files strictly exclude keystores and property files; verified via `git check-ignore -v`.
- [Build Artifact Binary Authenticity Check]: **PASS** — Authentic APKs (41.95 MB debug, 40.29 MB release) with valid Dalvik bytecode (`dex\n037\0`), binary XML, resources.arsc, and multidex.
- [Toolchain Zipalign & Apksigner Check]: **PASS** — `zipalign -c` verified successful; `apksigner` verified v1, v2, v3 schemes with matching certificate fingerprints.
- [Build Automation Script Forensic Check]: **PASS** — `apps/provider/scripts/build-apk.mjs` executes authentic commands without hardcoding or facades.
- [E2E Test Suite & Typecheck Integrity Check]: **PASS** — 0 TypeScript errors; 48/48 tests passed across all 4 tiers.

There are zero integrity violations, zero facade implementations, and zero hardcoded test outputs. All Milestone 4 deliverables are authentic and verified.

---

## 5. Verification Method

To independently reproduce this forensic audit:

1. **Verify Keystore Metadata**:
   ```powershell
   & "C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe" -list -v `
     -keystore "apps/provider/android/app/urbanassist-provider-release.keystore" `
     -storepass "UrbanAssistPro2026!"
   ```
   *Expected Output*: Contains `Alias name: urbanassist-provider`, `Valid from: ... until: Wed Mar 18 23:43:48 IST 2054`, `Subject Public Key Algorithm: 2048-bit RSA key`.

2. **Verify Git Ignore Exclusion**:
   ```bash
   git check-ignore -v apps/provider/android/app/urbanassist-provider-release.keystore
   ```
   *Expected Output*: `apps/provider/android/.gitignore:57:*.keystore`

3. **Verify Zipalign 4-byte Boundary Alignment**:
   ```powershell
   & "C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe" -c -v 4 "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
   ```
   *Expected Output*: Ends with `Verification succesful`.

4. **Verify Apksigner Cryptographic Schemes & Certificate**:
   ```powershell
   & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --verbose --min-sdk-version 21 "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
   & "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat" verify --print-certs "apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk"
   ```
   *Expected Output*: `Verifies`, `Verified using v1 scheme: true`, `Verified using v2 scheme: true`, `Verified using v3 scheme: true`, and SHA-256 fingerprint `97204141876d7d51ddb7ee05b3b8ed0bd49d9d6debed11c539d1323d8ed8eb37`.

5. **Execute Test Suite & Typecheck**:
   ```powershell
   pnpm --filter @urban-assist/provider typecheck
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Output*: 0 TypeScript errors and `TOTAL: 48 | 48 passed | 0 failed | 100% PASS`.
