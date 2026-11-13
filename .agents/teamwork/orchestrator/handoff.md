# Orchestrator Soft Handoff (State Dump) — Generation 1 to Generation 2

**Date**: 2026-10-31T12:50:00Z  
**Predecessor Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  
**Parent (Sentinel) Conversation ID**: `a00f8935-85dc-4095-a78f-8f8551dd8a56`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\orchestrator`  
**Handoff Type**: Soft Handoff (Succession Threshold Reached: 16 spawns completed)  

---

## 1. Milestone State

| Milestone | Scope / Features | Status | Notes & Outputs |
|---|---|---|---|
| **E2E Testing Track** | Test infra & runner (Tiers 1–4) | **DONE** | `TEST_INFRA.md`, `TEST_READY.md` published; 48/48 tests passing (100% pass) in `tests/e2e-provider-apk/`. |
| **Milestone 1** | Scaffolding & Native Android Project (F01–F04) | **IN_PROGRESS (Iteration 2)** | Iteration 1 implementation complete and verified clean by Forensic Auditor (CLEAN) and 2 Reviewers. Challenger `challenger_m1_2` gave REQUEST_CHANGES due to `google-services.json` missing client for `uk.co.urbanassist.provider.debug` when `applicationIdSuffix ".debug"` is active. Iteration 2 Explorers (3) have completed analysis with unanimous consensus on fix. Ready for Worker dispatch. |
| **Milestone 2** | Hardened Hosted Shell, Session Vault & Offline Fallback (F05–F07) | **PLANNED** | Scheduled next after M1 Gate clearance. |
| **Milestone 3** | Native Hardware Bridges & Booking Lifecycle Integration (F08–F13) | **PLANNED** | Camera, Geolocation, Push Notifications, Haptics, Back Button. |
| **Milestone 4** | Gradle Build Pipeline, Keystore Signing & Release Packaging (F14–F17) | **PLANNED** | Debug & release APK builds, PKCS12 keystore, zipalign, apksigner. |
| **Milestone 5 (Final)** | E2E Test Suite Pass (Tiers 1–4) & Tier 5 Adversarial Coverage Hardening | **PLANNED** | Full test suite execution and adversarial hardening. |

---

## 2. Active Subagents
- **None**. All 16 subagents spawned by Generation 1 have delivered their handoff reports and are retired.

---

## 3. Key Findings & Decisions Made

1. **Hosted Shell Architecture**:
   - `apps/provider` is a Next.js App Router application with dynamic server routes; static HTML export is not possible.
   - Runs as a hardened hosted shell loading remote origin `https://pro.urbanassist.co.uk` (or `http://10.0.2.2:3001` in dev), with local offline fallback asset `offline.html`.

2. **Milestone 1 Iteration 1 Gate Findings**:
   - `worker_m1`: Implemented all 13 Capacitor packages, `capacitor.config.ts`, and full `apps/provider/android` native project structure.
   - `reviewer_m1_1` & `reviewer_m1_2`: Both gave **APPROVE**.
   - `challenger_m1_1`: **APPROVE** (Plugin resolution, TypeScript, and unit tests clean).
   - `auditor_m1_1`: **CLEAN** (Zero integrity violations, genuine implementation, clean provenance).
   - `challenger_m1_2`: **REQUEST_CHANGES** because `cmd.exe /c "gradlew.bat :app:processDebugGoogleServices"` failed with `No matching client found for package name 'uk.co.urbanassist.provider.debug' in google-services.json`.

3. **Milestone 1 Iteration 2 Explorer Consensus (Explorers 1, 2, and 3)**:
   - **Root Cause**: `apps/provider/android/app/build.gradle` line 55 sets `applicationIdSuffix ".debug"`, producing package `uk.co.urbanassist.provider.debug` for debug builds. `google-services.json` currently only lists `uk.co.urbanassist.provider`.
   - **Recommended Fix (Option B)**: Update `apps/provider/android/app/google-services.json` to include both client entries (`uk.co.urbanassist.provider` and `uk.co.urbanassist.provider.debug`).
   - **Crucial Rule**: Do **NOT** remove `applicationIdSuffix ".debug"` in `apps/provider/android/app/build.gradle`. Removing it would violate Engineering Plan § 6.2 and § 7.2, break Feature F15 test assertions in `tests/e2e-provider-apk/tier1-features.spec.ts` (line 512), break `TEST_READY.md` (line 56), and cause Android OS package/signature and FileProvider authority collisions on test devices.
   - **Pre-validated Patch**: Ready at `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\proposed_google-services.json` and `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\google-services.patch`.

4. **Environment Execution Rules**:
   - Gradle commands in Windows PowerShell/cmd: Run `cmd.exe /c "gradlew.bat <tasks>"` with `BypassSandbox: true` to avoid daemon IPC socket drops.
   - Toolchains confirmed on host:
     - Android SDK 34 at `C:\Android\android-sdk`
     - Build-tools 35.0.0 (`zipalign.exe`, `apksigner.bat` at `C:\Android\android-sdk\build-tools\35.0.0`)
     - Oracle JDK 21.0.10 LTS at `C:\Program Files\Java\jdk-21.0.10`

---

## 4. Pending Decisions & Immediate Next Steps for Successor

### Immediate Next Step 1: Dispatch `worker_m1_it2`
Spawn a worker (`teamwork_worker`) to apply the fix:
- Working directory: `c:\workspace\urban-assist\.agents\teamwork\worker_m1_it2`
- Task: Replace `apps/provider/android/app/google-services.json` with the dual-client definition from `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\proposed_google-services.json`.
- Owned file: ONLY `apps/provider/android/app/google-services.json`.
- Keep `apps/provider/android/app/build.gradle` intact with `applicationIdSuffix ".debug"`.
- Verification commands the worker must run:
  1. `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices --no-daemon"` (Expect: BUILD SUCCESSFUL, code 0)
  2. `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processReleaseGoogleServices --no-daemon"` (Expect: BUILD SUCCESSFUL, code 0)
  3. `cmd.exe /c "cd apps\provider\android && gradlew.bat :app:processDebugGoogleServices :app:processReleaseGoogleServices --no-daemon"` (Expect: BUILD SUCCESSFUL, code 0)
  4. `node tests/e2e-provider-apk/run-all.mjs --tier=1` (Expect: 20/20 PASS)
  5. `pnpm --filter @urban-assist/provider typecheck` (Expect: code 0)
  6. `pnpm test apps/provider` (Expect: 25 test files / 119 tests PASS)

### Next Step 2: Milestone 1 Iteration 2 Gate
After `worker_m1_it2` completes, dispatch gate agents:
- 2 Reviewers (`teamwork_reviewer`)
- 2 Challengers (`teamwork_challenger`)
- 1 Forensic Auditor (`teamwork_auditor`) (Binary veto: CLEAN required!)
Evaluate `GATE_STATUS.md`. When all criteria pass (Auditor CLEAN, Reviewers APPROVE, Challengers confirm), mark Milestone 1 **DONE** in `PROJECT.md` and `progress.md`.

### Next Step 3: Advance to Milestone 2
Execute Milestone 2: Hardened Hosted Shell, Session Vault & Offline Fallback (F05, F06, F07):
- `apps/provider/public/offline.html`: Branded offline asset with auto-reconnect (`#092634`, `#FF6E42`).
- `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java`: Override `onPause`, `onStop`, `onDestroy` with synchronous `CookieManager.getInstance().flush()`.
- `apps/provider/lib/native/session-vault.ts`: Dual-layer Supabase token mirroring via `@capacitor/preferences` (`ua_pro_session_vault`) and re-hydration on boot.
- Wire into `apps/provider/app/providers.tsx`.

### Next Step 4: Advance to Milestones 3, 4, and 5
- Milestone 3: Hardware Bridges (`camera.ts`, `geolocation.ts`, `push.ts`, `haptics.ts`, `app-lifecycle.ts`, `AndroidManifest.xml` permissions).
- Milestone 4: Gradle Build Pipeline & Keystore Signing (`build-apk.mjs`, PKCS12 keystore generation, `assembleDebug`, `assembleRelease`, `zipalign -v -p 4`, `apksigner verify`).
- Milestone 5 (Final): E2E test suite pass across all tiers (`node tests/e2e-provider-apk/run-all.mjs`) & Tier 5 adversarial hardening.
- Final human report to Sentinel (`a00f8935-85dc-4095-a78f-8f8551dd8a56`).

---

## 5. Key Artifact Index

- Authoritative User Request: `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
- Master Engineering Plan: `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
- Master Project Architecture & Feature Inventory: `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
- Opaque-box E2E Test Infra: `c:\workspace\urban-assist\TEST_INFRA.md`
- Test Ready Report (48/48 PASS): `c:\workspace\urban-assist\TEST_READY.md`
- Gate Status Record: `c:\workspace\urban-assist\.agents\teamwork\orchestrator\GATE_STATUS.md`
- Working Memory / Briefing: `c:\workspace\urban-assist\.agents\teamwork\orchestrator\BRIEFING.md`
- Liveness Heartbeat & Progress Tracker: `c:\workspace\urban-assist\.agents\teamwork\orchestrator\progress.md`
- Proposed `google-services.json` Drop-in: `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\proposed_google-services.json`
- Proposed `google-services.patch`: `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_it2_3\google-services.patch`
- Forensic Audit Report (M1 It1): `c:\workspace\urban-assist\.agents\teamwork\auditor_m1_1\handoff.md`
