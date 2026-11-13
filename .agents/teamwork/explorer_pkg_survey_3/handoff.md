# Handoff Report: Automated Gradle Build and Release Signing Pipeline Survey (apps/provider/android)

## 1. Observation

Direct inspection of the Windows host toolchains, environment variables, filesystem paths, and authoritative engineering specifications in `docs/plans/provider-android-apk-capacitor-engineering-plan.md` established the following facts.

### 1.1 Android SDK and Build Tools Environment
Direct interrogation of the host environment variables and directory listings confirmed:
- `ANDROID_HOME` is set to `C:\Android\android-sdk`.
- `ANDROID_SDK_ROOT` is not explicitly declared in the host environment variables.
- The Android SDK platforms installed at `C:\Android\android-sdk\platforms` are:
  - `android-34` (Android 14, API Level 34)
  - `android-35` (Android 15, API Level 35)
  - `android-36` (API Level 36)
- The Android build-tools version installed at `C:\Android\android-sdk\build-tools` is `35.0.0`. Note that the engineering plan (`docs/plans/provider-android-apk-capacitor-engineering-plan.md:993`) referenced `34.0.0`, but this machine hosts `35.0.0`.
- The exact absolute paths to the packaging binaries are:
  - `zipalign.exe`: `C:\Android\android-sdk\build-tools\35.0.0\zipalign.exe` (size: 818,976 bytes, verified functional).
  - `apksigner.bat`: `C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat` (version `0.9`, verified functional via `cmd.exe /c "C:\Android\android-sdk\build-tools\35.0.0\apksigner.bat --version"`).
- Crucially, neither `zipalign.exe` nor `apksigner.bat` is present on the system `PATH`. When executing `Get-Command zipalign, apksigner`, PowerShell returns code 1 (no command found). Therefore, build scripts and CLI pipelines must either prepend `C:\Android\android-sdk\build-tools\35.0.0` to `PATH` or reference the tools via `$env:ANDROID_HOME\build-tools\35.0.0\...`.

### 1.2 Java Development Kit (JDK) and Keytool
Direct interrogation of Java binaries confirmed:
- `JAVA_HOME` is set to `C:\Program Files\Java\jdk-21.0.10`.
- Executing `& "C:\Program Files\Java\jdk-21.0.10\bin\java.exe" -version` outputs:
  ```
  java version "21.0.10" 2026-01-20 LTS
  Java(TM) SE Runtime Environment (build 21.0.10+8-LTS-217)
  Java HotSpot(TM) 64-Bit Server VM (build 21.0.10+8-LTS-217, mixed mode, sharing)
  ```
- `keytool.exe` is located at `C:\Program Files\Java\jdk-21.0.10\bin\keytool.exe` and is directly resolvable on `PATH`.
- `javac.exe` is located at `C:\Program Files\Common Files\Oracle\Java\javapath\javac.exe` (version `21.0.10.0`).
- Empirical testing of `keytool -genkeypair` verified that modern JDK 21 supports `-storepass:env <ENV_VAR>` and `-keypass:env <ENV_VAR>` with `-storetype PKCS12`. A test keypair was generated and verified non-interactively with zero manual prompts.

### 1.3 Windows Shell and Gradle Wrapper Incompatibilities
Testing the scripts recommended in `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (lines 137–138):
- Executing POSIX inline variable assignment in `cmd.exe` (`cmd.exe /c "CAPACITOR_ENV=development echo hello"`) fails with verbatim error:
  `'CAPACITOR_ENV' is not recognized as an internal or external command, operable program or batch file.`
- Executing POSIX relative paths in `cmd.exe` (`cmd.exe /c "./gradlew"`) fails with verbatim error:
  `'.' is not recognized as an internal or external command, operable program or batch file.`
- In Windows PowerShell, running `./gradlew` fails because Windows does not associate an interpreter with extensionless Unix shell scripts. The native Windows wrapper is `gradlew.bat`.
- In PowerShell, the proper invocation is `.\gradlew.bat <task>` or `cmd.exe /c "gradlew.bat <task>"`.

### 1.4 Authoritative Gradle Configuration in Engineering Plan
In `docs/plans/provider-android-apk-capacitor-engineering-plan.md`:
- Root `build.gradle` (lines 1009–1031) defines:
  - `com.android.tools.build:gradle:8.2.1`
  - `com.google.gms:google-services:4.4.1`
  - Repositories: `google()`, `mavenCentral()`
- App `build.gradle` (lines 1037–1112) defines:
  - `namespace "uk.co.urbanassist.provider"`
  - `compileSdkVersion 34`
  - `minSdkVersion 24`, `targetSdkVersion 34`, `versionCode 10001`, `versionName "1.0.1"`
  - `aaptOptions { noCompress "wav", "mp3" }` to prevent audio compression of emergency alert audio.
  - `signingConfigs.release` reading `System.getenv("KEYSTORE_PATH")`, `System.getenv("KEYSTORE_PASSWORD")`, `System.getenv("KEY_ALIAS")`, and `System.getenv("KEY_PASSWORD")`.
  - `buildTypes.debug` setting `applicationIdSuffix ".debug"`, `debuggable true`, `signingConfig signingConfigs.debug`, and `manifestPlaceholders = [cleartextTrafficPermitted: "true"]`.
  - `buildTypes.release` setting `manifestPlaceholders = [cleartextTrafficPermitted: "false"]`, `minifyEnabled false`, and conditionally attaching `signingConfigs.release`.
  - `compileOptions` targeting `JavaVersion.VERSION_17`.

### 1.5 Official Order of Operations for Release Signing
Official Android documentation confirms that when using `apksigner`, `zipalign` must always be executed **before** `apksigner`. Running `zipalign` on an APK that was already signed using `apksigner` modifies the zip archive structure and immediately invalidates the cryptographic v2/v3 signatures.

---

## 2. Logic Chain

The step-by-step reasoning connecting observations to architectural conclusions proceeds as follows:

1. **SDK and Build Tools Availability**: Observation 1.1 confirms `ANDROID_HOME=C:\Android\android-sdk`, platform `android-34`, and build-tools `35.0.0`. Because build-tools `35.0.0` is backward-compatible with API level 34, and platform `android-34` is present, the compilation pipeline can build the project without downloading additional SDK platforms.
2. **Path Resolution for CLI Binaries**: Observation 1.1 established that `zipalign.exe` and `apksigner.bat` are located under `C:\Android\android-sdk\build-tools\35.0.0\`, but neither is in `PATH`. Any command-line release pipeline that calls `zipalign` or `apksigner` directly will fail unless the execution environment explicitly prepends `C:\Android\android-sdk\build-tools\35.0.0` to `PATH` or references the binaries using `$env:ANDROID_HOME\build-tools\35.0.0\...`.
3. **Java 21 vs. Java 17 Compatibility**: Observation 1.2 confirmed that the host JDK is `21.0.10 LTS`, whereas the plan (Observation 1.4) references JDK 17 LTS. Technical research reveals that early Android Gradle Plugin releases (AGP 8.2.0) had a known `JdkImageTransform` crash when running under Java 21. However, AGP 8.2.1 and higher resolved this issue. Furthermore, Gradle 8.5 introduced official execution support for running on a Java 21 JVM. Therefore, pairing AGP 8.2.1 with Gradle Wrapper 8.5 enables the build pipeline to run smoothly on the host's Java 21 JDK while compiling bytecode that targets Java 17 compatibility (`JavaVersion.VERSION_17`).
4. **Local Properties Configuration**: Because `ANDROID_SDK_ROOT` is unset (Observation 1.1), Gradle builds on Windows should rely on a generated `apps/provider/android/local.properties` file specifying `sdk.dir=C\:\\Android\\android-sdk`. This guarantees unambiguous SDK location resolution across Gradle daemon processes.
5. **Cross-Platform Scripting Solution**: Observation 1.3 demonstrated that POSIX inline environment variables (`CAPACITOR_ENV=development`) and Unix path syntax (`./gradlew`) fail in Windows `cmd.exe` and PowerShell. To ensure that `pnpm --filter @urban-assist/provider cap:build:debug` and `cap:build:release` succeed on Windows, macOS, and Linux without platform branching, the build scripts in `package.json` should either use `cross-env` with `gradlew` or delegate to a lightweight cross-platform Node script (`apps/provider/scripts/build-apk.mjs`).
6. **Defensive Signing Configuration**: In `app/build.gradle`, reading keystore credentials strictly from `System.getenv("KEYSTORE_PATH")` using `file(...)` fails if the user passes relative paths or sets Gradle properties instead of environment variables. Wrapping keystore resolution to accept both Gradle properties (`findProperty`) and environment variables (`System.getenv`), resolving relative paths via `rootProject.file(...)`, and verifying `kFile.exists()` ensures that `assembleRelease` produces an unsigned APK when keystore credentials are not mounted, rather than failing compilation.
7. **Verification Integrity**: Based on Observation 1.5, the post-build signing pipeline must adhere strictly to:
   - Step 1: Run `gradlew.bat assembleRelease` to produce `app-release-unsigned.apk`.
   - Step 2: Run `zipalign -v -p 4` on the unsigned APK to align zip entries to 4-byte boundaries.
   - Step 3: Run `apksigner sign` on the aligned APK using the PKCS12 keystore.
   - Step 4: Verify memory alignment with `zipalign -c -v 4`.
   - Step 5: Verify cryptographic signatures with `apksigner verify --verbose --print-certs`.

---

## 3. Caveats

1. **Build Tools Version**: The engineering plan specified build-tools `34.0.0`, but the host contains `35.0.0`. `35.0.0` is fully backward-compatible with Android 14 (API 34) compilation, but all scripts referencing build-tools paths must explicitly point to `35.0.0`.
2. **SDK Dir Escaping in `local.properties`**: In Windows Java properties files, backslashes must be escaped or forward slashes used (e.g. `sdk.dir=C\:\\Android\\android-sdk` or `sdk.dir=C:/Android/android-sdk`). Unescaped backslashes will cause Gradle to fail with malformed unicode escape errors.
3. **Execution Environment**: Tests conducted during this investigation used PowerShell 7.6.6 and Command Prompt. If a developer runs builds within Git Bash, Unix commands (`./gradlew`) will succeed, but when invoked through pnpm scripts running via cmd.exe, `gradlew.bat` is required.
4. **Firebase Configuration**: If `google-services.json` is absent during initial compilation, the defensive `if (file("google-services.json").exists())` block in `app/build.gradle` must be present; otherwise, the Google Services Gradle plugin will throw a fatal build error.

---

## 4. Conclusion

The Windows host environment contains all necessary toolchains to compile, align, sign, and verify both debug and release APKs for Urban Assist Pro:
- **Android SDK**: `C:\Android\android-sdk` with Platform API 34 and Build-Tools `35.0.0`.
- **JDK Toolchain**: Oracle JDK 21.0.10 LTS at `C:\Program Files\Java\jdk-21.0.10` with `java.exe` and `keytool.exe` verified.
- **Gradle & AGP Compatibility**: Android Gradle Plugin `8.2.1` paired with Gradle Wrapper `8.5` provides complete compatibility with JDK 21 while targeting Java 17 bytecode.
- **Windows Invocation**: Invocations must use `gradlew.bat` and avoid POSIX-only inline environment variable syntax.
- **Release Signing Protocol**: When signing via CLI, `zipalign` must always precede `apksigner` to preserve APK Signature Scheme v2/v3 signatures.

### Concrete Implementation Blueprint

#### 1. Recommended `apps/provider/android/local.properties`
```properties
sdk.dir=C\:\\Android\\android-sdk
```

#### 2. Recommended `apps/provider/android/gradle/wrapper/gradle-wrapper.properties`
```properties
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\://services.gradle.org/distributions/gradle-8.5-all.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
```

#### 3. Recommended Root `apps/provider/android/build.gradle`
```groovy
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath 'com.android.tools.build:gradle:8.2.1'
        classpath 'com.google.gms:google-services:4.4.1'
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

task clean(type: Delete) {
    delete rootProject.buildDir
}
```

#### 4. Hardened App Module `apps/provider/android/app/build.gradle`
```groovy
apply plugin: 'com.android.application'

if (file("google-services.json").exists()) {
    apply plugin: 'com.google.gms.google-services'
}

def getKeystoreProperty(String envName, String propName) {
    return System.getenv(envName) ?: (project.hasProperty(propName) ? project.property(propName) : null)
}

def ksPath = getKeystoreProperty("KEYSTORE_PATH", "RELEASE_STORE_FILE")
def ksPass = getKeystoreProperty("KEYSTORE_PASSWORD", "RELEASE_STORE_PASSWORD")
def kAlias = getKeystoreProperty("KEY_ALIAS", "RELEASE_KEY_ALIAS")
def kPass  = getKeystoreProperty("KEY_PASSWORD", "RELEASE_KEY_PASSWORD")

android {
    namespace "uk.co.urbanassist.provider"
    compileSdkVersion 34

    defaultConfig {
        applicationId "uk.co.urbanassist.provider"
        minSdkVersion 24
        targetSdkVersion 34
        versionCode 10001
        versionName "1.0.1"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"

        aaptOptions {
            noCompress "wav", "mp3"
        }
    }

    signingConfigs {
        release {
            if (ksPath != null && ksPass != null && kAlias != null && kPass != null) {
                File kFile = new File((String) ksPath)
                if (!kFile.isAbsolute()) {
                    kFile = rootProject.file(ksPath)
                }
                if (kFile.exists()) {
                    storeFile kFile
                    storePassword ksPass
                    keyAlias kAlias
                    keyPassword kPass
                }
            }
        }
    }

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

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }
}

dependencies {
    implementation fileTree(dir: 'libs', include: ['*.jar'])
    implementation project(':capacitor-android')
    implementation project(':capacitor-cordova-android-plugins')
    implementation 'androidx.appcompat:appcompat:1.6.1'
    implementation 'androidx.coordinatorlayout:coordinatorlayout:1.2.0'
    implementation 'androidx.core:core-splashscreen:1.0.1'
    implementation 'com.google.firebase:firebase-messaging:23.4.1'
}

apply from: 'capacitor.build.gradle'
```

#### 5. Cross-Platform Build Script (`apps/provider/scripts/build-apk.mjs`)
To avoid Windows CLI failures with `CAPACITOR_ENV` and `./gradlew`, add `apps/provider/scripts/build-apk.mjs`:
```javascript
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const providerRoot = path.resolve(__dirname, '..');
const androidDir = path.join(providerRoot, 'android');
const mode = process.argv[2] === 'release' ? 'release' : 'debug';

console.log(`[build-apk] Synchronizing Capacitor assets for ${mode}...`);
const syncEnv = { ...process.env, CAPACITOR_ENV: mode === 'release' ? 'production' : 'development' };
const syncResult = spawnSync('npx', ['cap', 'sync', 'android'], {
  cwd: providerRoot,
  env: syncEnv,
  stdio: 'inherit',
  shell: true,
});

if (syncResult.status !== 0) {
  process.exit(syncResult.status || 1);
}

console.log(`[build-apk] Executing Gradle assemble${mode === 'release' ? 'Release' : 'Debug'}...`);
const gradlewCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const gradleTask = mode === 'release' ? 'assembleRelease' : 'assembleDebug';

const buildResult = spawnSync(gradlewCmd, [gradleTask], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: true,
});

process.exit(buildResult.status || 0);
```

In `apps/provider/package.json`:
```json
{
  "scripts": {
    "cap:sync": "cap sync android",
    "cap:open": "cap open android",
    "cap:build:debug": "node scripts/build-apk.mjs debug",
    "cap:build:release": "node scripts/build-apk.mjs release"
  }
}
```

---

## 5. Verification Method

To independently verify the toolchain, builds, alignment, and cryptographic signatures on this Windows workstation:

### 5.1 Toolchain Verification Commands
Run in PowerShell:
```powershell
# 1. Verify Java version and keytool
java -version
keytool -help

# 2. Verify Android SDK and build-tools
Test-Path "$env:ANDROID_HOME\platforms\android-34"
Test-Path "$env:ANDROID_HOME\build-tools\35.0.0\zipalign.exe"
cmd.exe /c "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat --version"
```
**Expected Outcome**: Returns `java version "21.0.10"`, `True` for platform 34 and `zipalign.exe`, and `0.9` for `apksigner.bat`.

### 5.2 Debug APK Build Verification
Run in PowerShell:
```powershell
cd c:\workspace\urban-assist\apps\provider
node scripts/build-apk.mjs debug
```
Or directly in `apps/provider/android`:
```powershell
cd c:\workspace\urban-assist\apps\provider\android
.\gradlew.bat assembleDebug
```
**Expected Outcome**: Build finishes with `BUILD SUCCESSFUL`, generating `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk`.

### 5.3 Release Keystore Generation
Run in PowerShell:
```powershell
$env:KEYSTORE_PASSWORD = "UrbanAssistRelease2026!"
$env:KEY_PASSWORD = "UrbanAssistRelease2026!"

keytool -genkeypair -v `
  -keystore c:\workspace\urban-assist\apps\provider\android\urbanassist-provider-release.keystore `
  -alias urbanassist-provider `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000 `
  -storepass:env KEYSTORE_PASSWORD `
  -keypass:env KEY_PASSWORD `
  -dname "CN=Urban Assist Pro, OU=Mobile Engineering, O=Urban Assist UK, C=GB" `
  -storetype PKCS12
```
**Expected Outcome**: Generates PKCS12 keystore file without interactive prompt.

### 5.4 Unsigned Release Compilation, Alignment, and Signing
Run in PowerShell:
```powershell
cd c:\workspace\urban-assist\apps\provider\android

# 1. Compile unsigned release
.\gradlew.bat assembleRelease

# 2. 4-byte Zip Alignment
$zipalign = "$env:ANDROID_HOME\build-tools\35.0.0\zipalign.exe"
& $zipalign -v -p 4 `
  app\build\outputs\apk\release\app-release-unsigned.apk `
  app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-aligned.apk

# 3. Alignment Verification
& $zipalign -c -v 4 app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-aligned.apk

# 4. Cryptographic Signing with v2/v3 signatures
$apksigner = "$env:ANDROID_HOME\build-tools\35.0.0\apksigner.bat"
cmd.exe /c "`"$apksigner`" sign --ks urbanassist-provider-release.keystore --ks-key-alias urbanassist-provider --ks-pass env:KEYSTORE_PASSWORD --key-pass env:KEY_PASSWORD --out app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-aligned.apk"

# 5. Cryptographic Signature Verification
cmd.exe /c "`"$apksigner`" verify --verbose --print-certs app\build\outputs\apk\release\UrbanAssistPro-v1.0.1-release.apk"
```
**Expected Outcome**:
- `zipalign -c -v 4` prints: `Verification succesful`.
- `apksigner verify` prints:
  ```
  Verifies
  Verified using v1 scheme (JAR signing): true
  Verified using v2 scheme (APK Signature Scheme v2): true
  Verified using v3 scheme (APK Signature Scheme v3): true
  Number of signers: 1
  Signer #1 certificate DN: CN=Urban Assist Pro, OU=Mobile Engineering, O=Urban Assist UK, C=GB
  ```

### 5.5 Invalidation Conditions
- Changing JDK to an unsupported version that breaks AGP 8.2.1.
- Running `zipalign` **after** `apksigner sign`, which immediately invalidates the v2/v3 signatures.
- Omitting `local.properties` when `ANDROID_SDK_ROOT` is unset.
- Invoking `./gradlew` from Windows `cmd.exe` directly.
