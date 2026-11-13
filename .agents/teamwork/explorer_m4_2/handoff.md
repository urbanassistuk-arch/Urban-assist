# Handoff Report: Keystore & SigningConfig Exploration

## 1. Observation

Direct inspection of the repository files, build configurations, and toolchain environments revealed the following verified observations:

First, in `apps/provider/android/app/build.gradle`, lines 8 to 15 implement an initial property resolver that only inspects generic environment variable names:
```groovy
def getKeystoreProperty(String envName, String propName) {
    return System.getenv(envName) ?: (project.hasProperty(propName) ? project.property(propName) : null)
}

def ksPath = getKeystoreProperty("KEYSTORE_PATH", "RELEASE_STORE_FILE")
def ksPass = getKeystoreProperty("KEYSTORE_PASSWORD", "RELEASE_STORE_PASSWORD")
def kAlias = getKeystoreProperty("KEY_ALIAS", "RELEASE_KEY_ALIAS")
def kPass  = getKeystoreProperty("KEY_PASSWORD", "RELEASE_KEY_PASSWORD")
```
The script does not inspect project-scoped environment variables such as `UA_KEYSTORE_PASSWORD`, `UA_KEY_PASSWORD`, `UA_KEY_ALIAS`, or `UA_KEYSTORE_PATH`.

Second, in `apps/provider/android/app/build.gradle`, lines 35 to 68 handle release signing configuration:
```groovy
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
```
Notice that line 40 uses `kFile = rootProject.file(ksPath)`. In this Gradle multi-project setup, `rootProject.file(...)` evaluates relative to `apps/provider/android/`. If a keystore is generated at the standard module path `apps/provider/android/app/urbanassist-provider-release.keystore` and `ksPath` is passed simply as `"urbanassist-provider-release.keystore"`, Gradle evaluates the path as `apps/provider/android/urbanassist-provider-release.keystore` and fails to find the file.

Third, in `apps/provider/android/.gitignore`, lines 55 to 59 show that keystore exclusions are commented out by default from the original template:
```gitignore
# Keystore files
# Uncomment the following lines if you do not want to check your keystore files in.
#*.jks
#*.keystore
```
In addition, in the root repository `.gitignore` (`c:\workspace\urban-assist\.gitignore`), lines 30 to 39 ignore `*.pem`, `*.p12`, and `*.pfx`, but neither `*.keystore` nor `*.jks` are listed. As a result, generating a release keystore in the repository would cause Git to track the sensitive binary keystore file.

Fourth, verification of the system JDK toolchain confirms `keytool` is available on the path under Java 21 (`21.0.10+8-LTS-217`). Direct test invocation of `keytool -genkeypair -v -keystore ... -storetype PKCS12 -alias ... -keyalg RSA -keysize 2048 -validity 10000 -dname "..." -storepass ... -keypass ...` confirmed that PKCS12 generation runs completely non-interactively with zero standard input prompts.

Fifth, Android SDK Build-Tools are installed at `C:\Android\android-sdk\build-tools\34.0.0` and `35.0.0`, containing `zipalign.exe` and `apksigner.bat`. Gradle wrapper `8.5` executes successfully using `.\gradlew.bat --no-daemon`.

## 2. Logic Chain

The reasoning linking these observations to the final architectural blueprint proceeds through five steps:

Step one begins with observation four regarding the keystore standard. The legacy Java Keystore (`JKS`) format is proprietary to Sun and Oracle runtimes and has been superseded by the open standard `PKCS12` (RFC 7292). Modern Android build tools and Google Play policies mandate standard PKCS12 keystores using RSA keys of at least 2048 bits (with 4096 bits supported for heightened cryptographic margins) and certificate validity extending at least 25 years. Setting validity to 10000 days (~27.4 years) ensures continuous signing validity well beyond 2050.

Step two addresses non-interactive execution for automated build scripts and CI environments. Keytool normally prompts for user input if passwords or distinguished name fields are omitted. Supplying `-storepass` and `-keypass` via arguments eliminates all interactive prompts. Under Java 9 and subsequent LTS versions including Java 17 and Java 21, the SunPKCS12 provider enforces that the private key password matches the keystore password. Providing identical values for `-storepass` and `-keypass` guarantees that keytool executes without warnings or pauses.

Step three addresses credential scoping and precedence from observation one. Monorepo projects often share CI runners where generic names like `KEYSTORE_PASSWORD` may conflict or be claimed by other projects. Scoping the primary variables with `UA_` prefix (`UA_KEYSTORE_PASSWORD`, `UA_KEY_PASSWORD`, `UA_KEY_ALIAS`, `UA_KEYSTORE_PATH`) ensures complete isolation. To preserve developer convenience and compatibility with standard tooling, the credential resolver should evaluate variables in strict precedence: `UA_*` environment variables first, generic `KEYSTORE_*` environment variables second, Gradle project properties (`-P` or `gradle.properties`) third, and fallback defaults fourth. In PKCS12, `UA_KEY_PASSWORD` defaults safely to `UA_KEYSTORE_PASSWORD`, and `UA_KEY_ALIAS` defaults to `"urbanassist-provider"`.

Step four addresses path resolution and fallback semantics from observation two. To support various developer workflows and CI layouts, the keystore file resolver must check absolute paths directly, then check relative to the app module (`file(ksPath)`), and finally check relative to the root Android project (`rootProject.file(ksPath)`). If the keystore file does not exist or credentials are not supplied, `signingConfigs.release.storeFile` must remain null. This ensures that `buildTypes.release` automatically compiles an unsigned release APK (`app-release-unsigned.apk`) without throwing build errors, supporting air-gapped signing and performance testing without requiring local secrets.

Step five addresses secret leakage prevention from observation three. Because both `apps/provider/android/.gitignore` and the root `.gitignore` currently omit active rules for `*.keystore` and `*.jks`, any newly generated keystore will immediately appear in Git status. Uncommenting the rules in `apps/provider/android/.gitignore` and adding them to the root `.gitignore` establishes two layers of protection against committing release signing keys.

## 3. Caveats

No caveats remain regarding toolchain availability or parameter compatibility. Both Java 21 LTS keytool and Android SDK Build-Tools 34.0.0 and 35.0.0 are verified and present on the system.

One operational assumption is made: in production CI/CD environments (such as GitHub Actions or self-hosted runners), keystore binary data is typically base64-encoded into secrets and decoded into `apps/provider/android/app/urbanassist-provider-release.keystore` prior to Gradle execution. The Gradle DSL designed here supports both this standard file location and arbitrary custom paths specified via `UA_KEYSTORE_PATH`.

A second operational note is that while RSA 2048-bit keys are fully approved by Google Play and provide optimal signing speed on developer laptops, RSA 4096-bit keys can be generated by replacing `-keysize 2048` with `-keysize 4096` with no code changes in Gradle.

## 4. Conclusion

The investigation yields three definitive artifacts for the Milestone 4 implementers:

### Artifact A: Exact Non-Interactive `keytool` Command

When executing from the root repository workspace in PowerShell:
```powershell
keytool -genkeypair -v `
  -keystore "apps/provider/android/app/urbanassist-provider-release.keystore" `
  -storetype PKCS12 `
  -alias "urbanassist-provider" `
  -keyalg RSA `
  -keysize 2048 `
  -validity 10000 `
  -dname "CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB" `
  -storepass "$env:UA_KEYSTORE_PASSWORD" `
  -keypass "$env:UA_KEY_PASSWORD"
```

When executing from `apps/provider/android/app` in Bash or POSIX shell:
```bash
keytool -genkeypair -v \
  -keystore urbanassist-provider-release.keystore \
  -storetype PKCS12 \
  -alias "urbanassist-provider" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB" \
  -storepass "${UA_KEYSTORE_PASSWORD}" \
  -keypass "${UA_KEY_PASSWORD}"
```

To inspect the generated keystore metadata without interactive prompts:
```bash
keytool -list -v \
  -keystore apps/provider/android/app/urbanassist-provider-release.keystore \
  -storepass "${UA_KEYSTORE_PASSWORD}"
```

### Artifact B: Authoritative Gradle Groovy DSL for `apps/provider/android/app/build.gradle`

The existing lines 8 to 15 and 35 to 68 in `apps/provider/android/app/build.gradle` should be upgraded with this drop-in specification:

```groovy
// ─────────────────────────────────────────────────────────────────────────────
// Credential Resolution Helper (UA_* precedence -> generic -> project properties)
// ─────────────────────────────────────────────────────────────────────────────
def getCredential(List<String> envNames, String propName, String defaultValue = null) {
    for (String envName : envNames) {
        def val = System.getenv(envName)
        if (val != null && !val.trim().isEmpty()) {
            return val.trim()
        }
    }
    if (project.hasProperty(propName)) {
        def val = project.property(propName)
        if (val != null && !val.toString().trim().isEmpty()) {
            return val.toString().trim()
        }
    }
    return defaultValue
}

// ─────────────────────────────────────────────────────────────────────────────
// Keystore Path Multi-Location Resolver (Absolute -> App Module -> Root Project)
// ─────────────────────────────────────────────────────────────────────────────
File resolveKeystoreFile(String path) {
    if (path == null || path.trim().isEmpty()) {
        return null
    }
    File candidate = new File(path)
    if (candidate.isAbsolute() && candidate.exists()) {
        return candidate
    }
    File appFile = file(path)
    if (appFile.exists()) {
        return appFile
    }
    File rootFile = rootProject.file(path)
    if (rootFile.exists()) {
        return rootFile
    }
    return null
}

def rawKsPath = getCredential(["UA_KEYSTORE_PATH", "KEYSTORE_PATH"], "RELEASE_STORE_FILE", "urbanassist-provider-release.keystore")
def ksPass    = getCredential(["UA_KEYSTORE_PASSWORD", "KEYSTORE_PASSWORD"], "RELEASE_STORE_PASSWORD")
def kAlias    = getCredential(["UA_KEY_ALIAS", "KEY_ALIAS"], "RELEASE_KEY_ALIAS", "urbanassist-provider")
def kPass     = getCredential(["UA_KEY_PASSWORD", "KEY_PASSWORD"], "RELEASE_KEY_PASSWORD", ksPass)
File ksFile   = resolveKeystoreFile(rawKsPath)
```

And within `android { ... }`:

```groovy
    signingConfigs {
        release {
            if (ksFile != null && ksPass != null && kAlias != null && kPass != null) {
                storeFile ksFile
                storePassword ksPass
                keyAlias kAlias
                keyPassword kPass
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
            // Graceful fallback: signs release APK if keystore exists, otherwise generates unsigned APK
            if (signingConfigs.release.storeFile != null && signingConfigs.release.storeFile.exists()) {
                signingConfig signingConfigs.release
            }
        }
    }
```

### Artifact C: `.gitignore` Protection Rules

In `apps/provider/android/.gitignore`, uncomment lines 57 and 58:
```gitignore
# Keystore files
*.jks
*.keystore
keystore.properties
signing.properties
```

In the root repository `.gitignore` (`c:\workspace\urban-assist\.gitignore`), add under the private keys section:
```gitignore
# Android keystore binaries and signing credentials — NEVER commit
*.keystore
*.jks
keystore.properties
signing.properties
```

### Artifact D: Manual Alignment & Signing Commands (Development Fallback)

If compiling release APKs without configuring environment variables, Gradle produces `app-release-unsigned.apk`. The APK can be manually aligned and signed using:

```bash
# 1. Align uncompressed resources to 4-byte boundaries
C:/Android/android-sdk/build-tools/34.0.0/zipalign.exe -v -p 4 \
  apps/provider/android/app/build/outputs/apk/release/app-release-unsigned.apk \
  apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-aligned.apk

# 2. Verify 4-byte alignment
C:/Android/android-sdk/build-tools/34.0.0/zipalign.exe -c -v 4 \
  apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-aligned.apk

# 3. Cryptographically sign with APK Signature Schemes v2/v3
C:/Android/android-sdk/build-tools/34.0.0/apksigner.bat sign \
  --ks apps/provider/android/app/urbanassist-provider-release.keystore \
  --ks-key-alias urbanassist-provider \
  --ks-pass env:UA_KEYSTORE_PASSWORD \
  --key-pass env:UA_KEY_PASSWORD \
  --out apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk \
  apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-aligned.apk

# 4. Verify cryptographic signatures
C:/Android/android-sdk/build-tools/34.0.0/apksigner.bat verify --verbose \
  apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk
```

## 5. Verification Method

To independently verify this exploration and any subsequent implementation:

1. Keystore Generation Test:
Set `$env:UA_KEYSTORE_PASSWORD = "TestPassWord2026!"` and `$env:UA_KEY_PASSWORD = "TestPassWord2026!"`, run the `keytool` command in a temporary directory or target path, and confirm `keytool -list -v -keystore ... -storepass "$env:UA_KEYSTORE_PASSWORD"` outputs the self-signed certificate with alias `urbanassist-provider` and owner `CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB`.

2. Unsigned Fallback Test:
Without setting any `UA_*` or `KEYSTORE_*` environment variables, execute `.\gradlew.bat --no-daemon assembleRelease` from `apps/provider/android`. Verify that Gradle completes with code 0 and outputs `apps/provider/android/app/build/outputs/apk/release/app-release-unsigned.apk`.

3. Signed Release Build Test:
With `urbanassist-provider-release.keystore` present and `UA_KEYSTORE_PASSWORD` and `UA_KEY_PASSWORD` exported, execute `.\gradlew.bat --no-daemon assembleRelease`. Verify that Gradle outputs `apps/provider/android/app/build/outputs/apk/release/app-release.apk`.

4. Cryptographic Signature Scheme Verification:
Run `C:\Android\android-sdk\build-tools\34.0.0\apksigner.bat verify --verbose apps/provider/android/app/build/outputs/apk/release/app-release.apk`. Confirm that the command reports:
- `Verified using v1 scheme (JAR signing): true`
- `Verified using v2 scheme (APK Signature Scheme v2): true`
- `Verified using v3 scheme (APK Signature Scheme v3): true`

5. Git Tracking Check:
Execute `git status --porcelain` and ensure that `apps/provider/android/app/urbanassist-provider-release.keystore` does not appear as an untracked file once the `.gitignore` rules are applied.
