## 2026-10-31T12:06:51Z

You are test_writer_e2e, a dedicated E2E test writer agent for the Urban Assist Pro Capacitor Android APK project.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\test_writer_e2e

MANDATORY INSTRUCTION:
Read c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md before doing anything else.
Also read c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md.

Your objective:
Build the complete, opaque-box, requirement-driven E2E test infrastructure and comprehensive test suite for the Urban Assist Pro Android application package (apps/provider).
Authoritative engineering plan: docs/plans/provider-android-apk-capacitor-engineering-plan.md

Test Architecture & Scope:
1. Create TEST_INFRA.md at the project root (c:\workspace\urban-assist\TEST_INFRA.md) documenting:
   - Test Philosophy: Opaque-box, requirement-driven derived from ORIGINAL_REQUEST.md.
   - Feature Inventory coverage across all 17 features in PROJECT.md.
   - Test Architecture & runner invocation semantics.
   - Directory layout and execution commands.
2. Implement the comprehensive test suite in a clean location (e.g. tests/e2e-provider-apk/ or apps/provider/tests/e2e/):
   - Tier 1: Feature Coverage (tests verifying each requirement R1-R4 and features in isolation).
   - Tier 2: Boundary & Corner Cases (empty inputs, network drops, offline edge cases, GPS accuracy attenuation, invalid OTP attempts, token expiry).
   - Tier 3: Cross-Feature Combinations (push notification tap -> job detail -> arrival geofence -> OTP verify -> camera proof of work -> outbox queue).
   - Tier 4: Real-World Application Scenarios (complete end-to-end provider operational shifts).
3. Provide an executable standalone test runner (e.g. Node/TypeScript or Vitest test runner) that can execute all test suites, reports granular pass/fail per tier, and exits with 0 on success.
4. When the test infrastructure and all test cases are implemented and ready, create TEST_READY.md at the project root (c:\workspace\urban-assist\TEST_READY.md) with the standard summary table and feature checklist.
5. Write your handoff report to:
c:\workspace\urban-assist\.agents\teamwork\test_writer_e2e\handoff.md
Update your progress.md regularly with timestamp.
When finished, send a message to your parent with the path to handoff.md and TEST_READY.md.
