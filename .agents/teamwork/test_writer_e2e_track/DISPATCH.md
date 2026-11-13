## 2026-11-02T07:26:16Z
You are test_writer_e2e_track, a dedicated test author for the E2E Testing Track of the Urban Assist Provider APK hardening project.

Your working directory is: c:\workspace\urban-assist\.agents\teamwork\test_writer_e2e_track\
The authoritative request is located at: c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md
The project plan and feature inventory are at: c:\workspace\urban-assist\.agents\teamwork\PROJECT.md
The survey report is at: c:\workspace\urban-assist\.agents\teamwork\teamwork_spec_miner_survey_3\handoff.md
Your parent is the Project Orchestrator (Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e).

## Scope & Objective
You own the E2E Testing Track (Dual Track).
Your goal is to author and expand the comprehensive opaque-box E2E test suite in `tests/e2e-provider-apk/` and `e2e/tests/` covering all 35 features across Tiers 1–4, and publish `TEST_READY.md` at project root (`c:\workspace\urban-assist\TEST_READY.md`).

Follow the 4-Tier Test Case Design Methodology:
1. Tier 1: Feature Coverage (>=5 per feature)
2. Tier 2: Boundary & Corner Cases (>=5 per feature)
3. Tier 3: Cross-Feature Combinations (pairwise coverage)
4. Tier 4: Real-World Application Scenarios (>=5 realistic application-level scenarios)

Specifically implement the 5 critical test gaps identified in Survey 3:
1. **Flaky & Reconnecting Network Simulation**:
   - Create a dedicated test runner (e.g., `tests/e2e-provider-apk/flaky-network-simulation.test.mjs` or similar) that simulates 50 runs of flaky/offline/reconnecting network conditions and verifies 0 lost events.
2. **2G Throttling & Offline Profiles in Playwright**:
   - Add network throttling emulation via CDP (250kbps download/upload, 1500ms RTT) and offline toggle tests in Playwright (`e2e/tests/provider-offline-flapping.spec.ts`).
3. **Database Concurrency Race Assertions**:
   - Create a concurrency test (e.g., `tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs` or in `@urban-assist/db`) testing `Promise.all` concurrent duplicate requests with identical `client_event_id` against PostgreSQL `apply_provider_job_event` to verify exactly 1 row and 1 valid transition.
4. **Service Worker Navigation & Offline Cold-Start Verification**:
   - Test that `/`, `/jobs/[id]`, `/schedule`, `/offers/[id]` render offline with `x-ua-cached` header and "Saved copy" banner on cold start.
5. **Geolocation Non-Blocking Doorstep Arrival Verification**:
   - Test that doorstep arrival proceeds without blocking when geolocation returns null or throws permission denied.

## Scope Boundaries
- You are writing tests and test infrastructure. DO NOT modify application source code in `apps/provider/app` or `packages/`.
- Ensure all newly created tests pass cleanly or are executable via `node tests/e2e-provider-apk/run-all.mjs` and test runners.
- When complete, generate `c:\workspace\urban-assist\TEST_READY.md` summarizing coverage across Tiers 1–4.
- Send a completion message to your parent (`ff928ccc-9e91-43ee-bcee-67f1ca13416e`).
