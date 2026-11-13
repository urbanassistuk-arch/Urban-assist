# Dispatch Assignment: Milestone 4 Challenger 1 (Build Script & Keystore Adversarial Challenger)

**Timestamp**: 2026-10-31T18:30:00Z  
**Role**: `teamwork_challenger`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\challenger_m4_1`  
**Parent Orchestrator ID**: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`  

## Reference Documents (Mandatory Reading)
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\.agents\teamwork\worker_m4\handoff.md`

## Mission
Adversarially challenge the build scripts and keystore configuration:
1. Challenge CLI Flags & Argument Validation in `apps/provider/scripts/build-apk.mjs`:
   - Test `--help` (should display usage and exit 0).
   - Test invalid flags like `--type=invalid` or unknown arguments (should fail gracefully with actionable error).
   - Test `--skip-sync` flag.
2. Challenge Environment Variable Overrides & Fallbacks:
   - Test running with explicit `UA_RELEASE_KEYSTORE_PATH` or `KEYSTORE_PATH` pointing to the release keystore.
   - Test behavior when keystore password or credentials are incorrect (should fail cleanly without unhandled exceptions).
   - Test behavior when keystore file is absent (should fallback to unsigned release APK if Gradle builds release without signing config, or report clear diagnostic).
3. Challenge Clean Build Execution:
   - Test `--clean` or `./gradlew clean` with BypassSandbox to verify build cache invalidation.
4. Note on Execution:
   - As documented, Windows sandbox isolates loopback TCP for Gradle daemon. Any Gradle commands or build script runs that invoke Gradle must be executed with `BypassSandbox: true`.

## Deliverables
Write your challenge report to `c:\workspace\urban-assist\.agents\teamwork\challenger_m4_1\handoff.md` with:
- Observation (verified test execution results and outputs)
- Logic Chain
- Stress Test Suite / Scenarios evaluated
- Conclusion with explicit Verdict: `APPROVE` or `REQUEST_CHANGES`
- Verification Method

Communicate your completion back to the parent orchestrator via `send_message`.
