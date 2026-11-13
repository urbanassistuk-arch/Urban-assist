# Dispatch Assignment: Milestone 5 Tier 5 Challenger 2 (Shell, Session Vault & Build Pipeline White-Box Hardening)

**Timestamp**: 2026-10-31T18:45:00Z  
**Role**: `teamwork_challenger`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\challenger_m5_2`  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  

## Reference Documents (Mandatory Reading)
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\TEST_READY.md`
5. `c:\workspace\urban-assist\TEST_INFRA.md`

## Mission (Tier 5 Adversarial Coverage Hardening)
Perform white-box source code inspection and generate adversarial stress test cases for Hosted Shell, Session Vault, and Build Pipeline:
1. Target Modules:
   - `apps/provider/lib/native/session-vault.ts`
   - `apps/provider/capacitor.config.ts`
   - `apps/provider/public/offline.html`
   - `apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java`
   - `apps/provider/scripts/build-apk.mjs`
   - `apps/provider/android/app/build.gradle`
2. White-Box Analysis:
   - Identify untested code paths, edge cases, failure states, and security boundaries.
   - Specifically test:
     - Session Vault: Corrupted JSON strings in native preferences, missing tokens, token expiration calculation ($< 60\text{s}$ buffer), concurrent read/write race conditions, null sessions clearing native vault.
     - Hosted Shell & Offline: `offline.html` reconnect retry loop, offline event listener attachment, `MainActivity.java` synchronous `flush()` lifecycle hooks.
     - Build Pipeline: Toolchain paths containing spaces or special characters, execution with non-zero exit codes, unsigned APK fallback integrity.
     - Security & Android Manifest: Verification of `usesCleartextTraffic=false` for release APK, debuggable flag stripping, permission minimization.
3. Deliverables:
   - Create or extend Tier 5 test suite in `tests/e2e-provider-apk/tier5-shell-pipeline.spec.ts` (or run via standalone node runner / vitest).
   - Execute all generated tests and verify 100% pass rate.
   - Run full E2E suite (`node tests/e2e-provider-apk/run-all.mjs`) to verify zero regressions.
   - Deliver comprehensive report to `c:\workspace\urban-assist\.agents\teamwork\challenger_m5_2\handoff.md` with explicit Verdict: `APPROVE` or `REQUEST_CHANGES`.

When complete, notify parent orchestrator via `send_message`.


## 2026-10-31T18:41:45Z
You are challenger_m5_2, a code-executing adversarial verifier for Milestone 5 Phase 2 (Tier 5 Adversarial Coverage Hardening) of the Urban Assist Pro provider Android packaging project.

Your assigned role and instructions are in:
c:\workspace\urban-assist\.agents\teamwork\challenger_m5_2\DISPATCH.md

Mandatory references to read:
1. c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
2. c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md
3. c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md
4. c:\workspace\urban-assist\TEST_READY.md
5. c:\workspace\urban-assist\TEST_INFRA.md

Your focus:
White-box source code audit and adversarial stress testing of Hosted Shell, Session Vault, and Build Pipeline:
- apps/provider/lib/native/session-vault.ts
- apps/provider/capacitor.config.ts
- apps/provider/public/offline.html
- apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java
- apps/provider/scripts/build-apk.mjs
- apps/provider/android/app/build.gradle

Author and execute Tier 5 adversarial tests, verify 100% pass, run node tests/e2e-provider-apk/run-all.mjs, and deliver your report with an explicit Verdict (APPROVE or REQUEST_CHANGES) to:
c:\workspace\urban-assist\.agents\teamwork\challenger_m5_2\handoff.md

When complete, notify the parent orchestrator via send_message.
