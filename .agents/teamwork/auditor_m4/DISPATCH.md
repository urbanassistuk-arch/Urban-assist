# Dispatch Assignment: Milestone 4 Forensic Integrity Auditor

**Timestamp**: 2026-10-31T18:30:00Z  
**Role**: `teamwork_auditor`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\auditor_m4`  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  

## Reference Documents (Mandatory Reading)
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m4\handoff.md`

## Mission
Conduct a thorough, unsparing forensic integrity audit of Milestone 4:
1. Keystore Authenticity & Non-Commitment:
   - Check `apps/provider/android/app/urbanassist-provider-release.keystore`.
   - Inspect with `keytool` to verify real certificate validity, serial numbers, RSA key length, SHA-256 fingerprint.
   - Run `git status`, `git log`, and `git check-ignore -v` to ensure no keystore or credential properties files are tracked or staged in git.
2. Build Artifact Authenticity:
   - Verify `apps/provider/android/app/build/outputs/apk/debug/app-debug.apk` and `apps/provider/android/app/build/outputs/apk/release/UrbanAssistPro-v1.0.1-release.apk`.
   - Inspect file headers, ZIP structure, DEX bytecode headers, resource tables, and signing blocks.
   - Ensure these are authentic binaries produced by AGP/Gradle/Build-Tools, NOT empty mock files, dummy stubs, or pre-baked archives.
3. Build Script Authenticity:
   - Inspect `apps/provider/scripts/build-apk.mjs` for authentic logic.
   - Verify there is no hardcoding of fake `zipalign` or `apksigner` outputs, fake success strings, or bypassed compilation steps.
4. Test Runner & E2E Test Suite Integrity:
   - Inspect `tests/e2e-provider-apk/` and `apps/provider/package.json` to verify that test assertions and script commands are genuine, non-tampered, and execute authentic assertions.
5. Integrity Forensics Checks:
   - Static analysis of all M4 files.
   - Check for cheating, test result mocking, facade classes, or circumvented requirements.

## Verdict Criteria
- If ANY tampering, hardcoded verification strings, facade scripts, or secret leakage is detected:
  Verdict must be **INTEGRITY VIOLATION** with full forensic evidence.
- If and only if all implementations, artifacts, git protections, and build pipelines are authentic and untampered:
  Verdict must be **CLEAN**.

## Deliverables
Write your forensic audit report to `c:\workspace\urban-assist\.agents\teamwork\auditor_m4\handoff.md` with:
- Observation (forensic checks performed and exact commands/outputs)
- Logic Chain & Evidence Matrix
- Caveats
- Conclusion with explicit Verdict: `CLEAN` or `INTEGRITY VIOLATION`
- Verification Method

Communicate your completion back to the parent orchestrator via `send_message`.
