# BRIEFING — 2026-10-31T12:45:00Z

## Mission
Investigate Firebase/Google Services JSON client schema structure and Android Gradle configuration to solve the ':app:processDebugGoogleServices' failure and provide exact patches and recommendations.

## 🔒 My Identity
- Archetype: explorer
- Roles: read-only investigation, schema & gradle analysis, synthesis
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Milestone 1 (Iteration 2)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT edit or modify source code files. Write only metadata in your folder.
- Follow Handoff Protocol (5 sections: Observation, Logic Chain, Caveats, Conclusion, Verification Method).

## Current Parent
- Conversation ID: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Updated: not yet

## Investigation State
- **Explored paths**: `apps/provider/android/app/google-services.json`, `apps/provider/android/app/build.gradle`, `apps/provider/android/app/src/main/AndroidManifest.xml`, `tests/e2e-provider-apk/tier1-features.spec.ts`, `TEST_READY.md`, `docs/plans/provider-android-apk-capacitor-engineering-plan.md`, `challenger_m1_2/handoff.md`.
- **Key findings**:
  1. The Google Services Gradle plugin matches each build variant's resolved package name against `client.client_info.android_client_info.package_name`.
  2. Because `buildTypes.debug` defines `applicationIdSuffix ".debug"`, the debug package name is `uk.co.urbanassist.provider.debug`, which is absent from `google-services.json`, causing `:app:processDebugGoogleServices` failure.
  3. Adding a second client for `uk.co.urbanassist.provider.debug` to `client[]` in `google-services.json` resolves this error completely.
  4. Keeping `applicationIdSuffix ".debug"` in `build.gradle` is strictly required to satisfy `TEST_READY.md` line 56, `tier1-features.spec.ts` line 512-514, and prevent `FileProvider` authority collision on Android test devices.
  5. Maximum defense-in-depth is achieved by registering both `uk.co.urbanassist.provider` and `uk.co.urbanassist.provider.debug` in `google-services.json` while keeping `applicationIdSuffix ".debug"`.
- **Unexplored areas**: None within the scope of this investigation.

## Key Decisions Made
- Recommend keeping `applicationIdSuffix ".debug"` in `build.gradle` and adding `uk.co.urbanassist.provider.debug` client entry to `google-services.json`.
- Provide complete drop-in replacement and unified patch for `google-services.json`.
- Provide alternative patch for `build.gradle` if single-package debug parity is ever chosen.

## Artifact Index
- DISPATCH.md — incoming dispatch instructions
- progress.md — liveness heartbeat
- proposed_google-services.json — drop-in replacement file
- google-services.patch — unified diff for google-services.json
- build-gradle-remove-suffix.patch — alternative diff for build.gradle
- handoff.md — final 5-component report
