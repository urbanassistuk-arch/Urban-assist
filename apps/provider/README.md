# Urban Assist Pro — provider app & Android APK

The provider app is a Next.js app (`pnpm dev` on port 3001). The Android APK is a
**hosted Capacitor 6 shell**: it does not bundle the website, it opens
`server.url` from `capacitor.config.ts` in a WebView. Which URL that is depends
only on `CAPACITOR_ENV` at `cap sync` time:

| `CAPACITOR_ENV` | `server.url` | Use |
|---|---|---|
| `production` | `https://provider.urbanassist.co.uk` | release APK |
| anything else (default `development`) | `CAPACITOR_DEV_URL` or `http://10.0.2.2:3001` | debug APK |

`cap sync` writes one `android/app/src/main/assets/capacitor.config.json`, so
**always re-sync before switching between debug and release builds.**

All commands below run from `apps/provider` unless noted. Paths are for this
Windows machine; adjust on another one.

---

## 1. Prerequisites (once)

- Node 22+ and pnpm (`pnpm install` at the repo root)
- JDK 17+ (this machine: JDK 21)
- Android SDK — `ANDROID_HOME=C:\Android\android-sdk`, and
  `android/local.properties` containing `sdk.dir=C\:\\Android\\android-sdk`
- `adb` = `%ANDROID_HOME%\platform-tools\adb.exe`
- Phone: Settings → About → tap *Build number* 7× → Developer options →
  **USB debugging** on. Plug in, accept the "Allow USB debugging" prompt.

```bash
"$ANDROID_HOME/platform-tools/adb.exe" devices -l   # phone must show as "device"
```

---

## 2. Debug APK

Debug builds install as a separate app (`uk.co.urbanassist.provider.debug`), so
they sit next to the release app. WebView debugging is ON (console logs visible).

### 2a. Debug APK against the LIVE site (easiest for phone testing)

```bash
CAPACITOR_ENV=development CAPACITOR_DEV_URL=https://provider.urbanassist.co.uk npx cap sync android
cd android && ./gradlew assembleDebug --no-daemon && cd ..
# -> android/app/build/outputs/apk/debug/app-debug.apk
```

### 2b. Debug APK against your local dev server

```bash
pnpm dev                                    # terminal 1: Next on :3001
# Emulator: default URL http://10.0.2.2:3001 works as-is
pnpm build:apk:debug                        # sync (development) + assembleDebug
# Real phone on the same Wi-Fi: use your PC's LAN IP instead
CAPACITOR_ENV=development CAPACITOR_DEV_URL=http://192.168.1.50:3001 npx cap sync android
cd android && ./gradlew assembleDebug --no-daemon
```

Equivalent npm scripts: `pnpm build:apk:debug` (via `scripts/build-apk.mjs`) or
`pnpm cap:build:debug`.

---

## 3. Release APK (signed)

### 3a. Signing — one-time setup

The keystore lives at `android/app/urbanassist-provider-release.keystore`
(gitignored, alias `urbanassist-provider`). Passwords are **never** committed:
put them in your **user-level** Gradle properties, outside the repo:

```properties
# C:\Users\<you>\.gradle\gradle.properties
RELEASE_STORE_PASSWORD=<keystore password>
RELEASE_KEY_PASSWORD=<key password>
```

(Environment variables `UA_KEYSTORE_PATH`, `UA_KEYSTORE_PASSWORD`,
`UA_KEY_ALIAS`, `UA_KEY_PASSWORD` also work and take precedence.)

Without passwords Gradle builds an **unsigned** APK, which Android refuses to
install.

> The current keystore is a **test/sideload key**. Before publishing to the
> Play Store, create a dedicated upload keystore with a strong password that is
> never shared in chat or committed — Play ties the app to it permanently.
>
> ```bash
> keytool -genkeypair -keystore upload.keystore -storetype PKCS12 \
>   -alias urbanassist-provider -keyalg RSA -keysize 2048 -validity 10000 \
>   -dname "CN=Urban Assist Pro, O=Urban Assist, C=GB"
> ```

### 3b. Build

```bash
CAPACITOR_ENV=production npx cap sync android
cd android && ./gradlew assembleRelease --no-daemon && cd ..
# -> android/app/build/outputs/apk/release/app-release.apk  (signed, v2 scheme)
```

or `pnpm build:apk:release` (syncs production, then builds).
Known quirk: when Gradle has signed the APK itself, `build-apk.mjs` still looks
for `app-release-unsigned.apk` and exits 1 at the end — the signed
`app-release.apk` is fine.

### 3c. Release guard

`android/app/build.gradle` **fails the release build** unless the synced
`capacitor.config.json` points at `https://provider.urbanassist.co.uk` with
cleartext off. If you see `Release guard: … server.url is 'http://10.0.2.2:3001'`,
run `CAPACITOR_ENV=production npx cap sync android` and build again.

### 3d. Verify a release APK

```bash
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
"$BT/apksigner.bat" verify --print-certs -v android/app/build/outputs/apk/release/app-release.apk
unzip -p android/app/build/outputs/apk/release/app-release.apk assets/capacitor.config.json | grep '"url"'
```

### 3e. Push notifications (FCM)

Needs the **real** `android/app/google-services.json` from the Firebase
console (Android app `uk.co.urbanassist.provider`; add
`uk.co.urbanassist.provider.debug` too for debug builds). The file in the repo
today is a dev stub (`urban-assist-pro-dev`): the app runs, but job-offer
pushes will not arrive.

---

## 4. Install on a phone

```bash
ADB="$ANDROID_HOME/platform-tools/adb.exe"
"$ADB" install -r android/app/build/outputs/apk/release/app-release.apk   # release
"$ADB" install -r android/app/build/outputs/apk/debug/app-debug.apk       # debug
"$ADB" shell monkey -p uk.co.urbanassist.provider -c android.intent.category.LAUNCHER 1        # launch release
"$ADB" shell monkey -p uk.co.urbanassist.provider.debug -c android.intent.category.LAUNCHER 1  # launch debug
"$ADB" uninstall uk.co.urbanassist.provider        # remove (needed if the signing key changed)
```

`INSTALL_FAILED_UPDATE_INCOMPATIBLE` = the installed copy was signed with a
different key → uninstall first.

---

## 5. Logs

```bash
ADB="$ANDROID_HOME/platform-tools/adb.exe"
"$ADB" logcat -c                                          # clear
PID=$("$ADB" shell pidof uk.co.urbanassist.provider.debug)
"$ADB" logcat --pid=$PID                                  # everything from the app
"$ADB" logcat --pid=$PID | grep -E "Capacitor|chromium"   # bridge + WebView
"$ADB" logcat -b crash                                    # native crashes
```

- **JS console / network / service worker** (debug builds only): open
  `chrome://inspect/#devices` in desktop Chrome with the phone plugged in →
  *inspect* under "Urban Assist Pro". Release builds have WebView debugging
  off, so only native logs are visible.
- Permissions granted to the app:
  `"$ADB" shell dumpsys package uk.co.urbanassist.provider | grep "permission.*granted"`
- Is the en-route tracking service running:
  `"$ADB" shell dumpsys activity services uk.co.urbanassist.provider | grep BackgroundGeolocation`
- Screenshot: `"$ADB" exec-out screencap -p > screen.png` (a locked phone
  captures black — unlock first).

---

## 6. On-device test checklist (poor-network work, PRs #211–#219)

1. **Offline cold start** — open a job online, close the app, airplane mode on,
   reopen: the job shows with "Saved copy from HH:MM". Sign out, repeat: no
   job details.
2. **Offline swipes** — airplane mode, swipe on-the-way / arrived / start /
   complete (+photo): "Queued — sends when online"; airplane off: all land
   once, photo uploads after the completion.
3. **En-route tracking** — swipe "start route": location (+ notifications on
   Android 13+) prompts, notification "On the way to <postcode area>"; switch to
   Google Maps for 10+ min; swipe "arrived" → notification gone.
4. **Smoke** — push, camera, haptics, hardware back button still work
   (`android.useLegacyBridge` is on for the tracking plugin).

Demo provider numbers sign in with the fixed OTP `123456`.

---

## 7. Other useful commands

```bash
pnpm cap:open                         # open android/ in Android Studio
cd android && ./gradlew clean         # clean native build outputs
cd android && ./gradlew preReleaseBuild   # run only the release guard
CAPACITOR_ENV=development npx cap sync android   # restore the default debug config
```
