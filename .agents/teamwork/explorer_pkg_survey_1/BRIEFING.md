# BRIEFING — 2026-10-31T12:03:00Z

## Mission
Investigate Capacitor 6.x scaffolding and native Android project setup for packaging Urban Assist Pro provider application (apps/provider).

## 🔒 My Identity
- Archetype: explorer
- Roles: Read-only investigation: analyze problems, synthesize findings, produce structured reports
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_1
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Provider Android APK Capacitor 6.x Scaffolding & Setup Survey

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT place source code, tests, or data files in .agents/teamwork/
- Never name a file AGENTS.md or GEMINI.md in teamwork folder
- Communicate findings via files and coordination via send_message to parent 448ceb65-6956-4206-9e6d-a1b2f9521ff5

## Current Parent
- Conversation ID: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `docs/plans/provider-android-apk-capacitor-engineering-plan.md` (authoritative engineering blueprint)
  - `apps/provider/package.json` & root `package.json`, `pnpm-workspace.yaml`
  - `apps/provider/public/` & `apps/provider/lib/` (haptics, post-location, compress-image, outbox)
  - `apps/provider/next.config.js` & `tooling/security-headers.js`
  - Local toolchains: JDK 21 (`C:\Program Files\Java\jdk-21.0.10`), Android SDK API 34/35/36 (`C:\Android\android-sdk`), Build Tools 35.0.0 (`zipalign`, `apksigner`, `aapt2`), Gradle caches
- **Key findings**:
  1. Capacitor 6.x runtime packages (`@capacitor/core@^6.1.2`, `@capacitor/android@^6.1.2`, and 11 official plugins) + dev dependency `@capacitor/cli@^6.1.2` must be scoped strictly to `apps/provider/package.json`.
  2. The monorepo uses pnpm 9 workspaces without Turbo. Scoping dependencies to `apps/provider` ensures pnpm creates symlinks inside `apps/provider/node_modules`, which matches the `../node_modules/@capacitor/android/capacitor` relative path in `android/settings.gradle`.
  3. `capacitor.config.ts` must implement Hardened Hosted Shell targeting `https://pro.urbanassist.co.uk` (or `http://10.0.2.2:3001` in dev), with `webDir: 'public'`, `errorPath: 'offline.html'`, and strict domain navigation allowlists.
  4. Cold offline fallback `offline.html` must reside in `apps/provider/public/offline.html` (synced to `android/app/src/main/assets/public/offline.html`) with inline styling and auto-reconnect logic.
  5. `npx cap add android` creates the Android Studio container. 8 critical files require configuration: `variables.gradle` (SDK 24-34), root `build.gradle` (Google Services classpath), `app/build.gradle` (conditional Google Services, namespace, signing, cleartext traffic placeholders), `AndroidManifest.xml` (permissions, hardware features, singleTask activity, deep links, FCM meta-data), `MainActivity.java` (synchronous `CookieManager.flush()` in onPause/onStop/onDestroy), `strings.xml`, `styles.xml`, and `google-services.json`.
  6. Machine environment already contains JDK 21, Android SDK platform 34, build-tools 35.0.0 (`zipalign.exe`, `apksigner.bat`), and accepted Android SDK licenses.
- **Unexplored areas**: None; all 5 prompt objectives thoroughly surveyed.

## Key Decisions Made
- Concluded exhaustive survey and structured findings for implementation workers into `handoff.md`.

## Artifact Index
- DISPATCH.md — Initial dispatch instructions
- progress.md — Heartbeat and progress tracking
- BRIEFING.md — Working memory index
- handoff.md — 5-component authoritative handoff report
