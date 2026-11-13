# BRIEFING — 2026-11-02T07:40:00Z

## Mission
Deeply investigate client-side Outbox implementation and storage architecture for Milestone 1 (Features 1–3, 5–7): persistent client_event_id, response classifier in classifyReply, storage persistence layer (IndexedDB / navigator.storage.persist()), realtime status event ordering, and offline start code UI.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, investigator
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_1
- Original parent: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
- Milestone: Milestone 1 (F01 & F02)
- Reassigned parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e (Milestone 1 P0 Outbox Reliability & Atomic Event Reservation)

## 🔒 Key Constraints
- Read-only investigation — do NOT implement code changes in the project
- Working directory metadata only in c:\workspace\urban-assist\.agents\teamwork\explorer_m1_1
- Output: 5-component handoff.md and completion message via send_message to parent (448ceb65-6956-4206-9e6d-a1b2f9521ff5)
- Milestone 1 P0 Outbox Reliability & Atomic Event Reservation investigation: Read-only, no direct source code edits. Produce structured fix recommendations in handoff.md and send completion message to ff928ccc-9e91-43ee-bcee-67f1ca13416e.

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T07:40:00Z

## Investigation State
- **Explored paths**:
  - `apps/provider/lib/outbox.ts` (lines 1–594)
  - `apps/provider/lib/outbox.test.ts` (lines 1–345)
  - `apps/provider/components/outbox-replayer.tsx` (lines 1–198)
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 1–1584)
  - `apps/provider/app/offline/page.tsx` & `apps/provider/public/offline.html`
  - `apps/provider/android/app/src/main/assets/public/offline.html` & `capacitor.config.json`
  - `apps/provider/capacitor.config.ts` & `apps/provider/scripts/build-apk.mjs`
  - `tests/e2e-provider-apk/support/contracts.ts` & `flaky-network-simulation.test.mjs`
  - `tests/e2e-provider-apk/tier1-features.spec.ts` & `tier2-boundaries.spec.ts`
- **Key findings**:
  1. Persistent `client_event_id`: Generated via `newEventId()` (`crypto.randomUUID()`) *before* live fetch in both `updateStatus` (line 646) and `uploadCompletion` (line 800) in `job-detail-client.tsx`. Reused verbatim in `queueStatus` / `queueCompletion` for outbox persistence and replay.
  2. Response classifier: `classifyReply` in `outbox.ts:266-296` fully implements 2xx/dup (evict), 408/429/5xx (jitter backoff + per-booking halt), 401 (auth pause + refreshSession), 400 invalid_status_transition (re-reads server status; applied if past target, else dead-letter), and 400 invalid_start_code (dead-letter + hold subsequent entries). Terminal failures are never auto-deleted.
  3. Storage layer: `apps/provider/lib/storage.ts` does not exist yet. `navigator.storage.persist()` is currently called lazily on `enqueue()`, not at app boot. Keys are `outbox:index`, `outbox:entry:<id>`, `outbox:photo:<id>`. Proposed new `storage.ts` coordinator resolves key mapping and early persistence.
  4. Realtime status ordering defect: In `job-detail-client.tsx:456`, incoming `postgres_changes` UPDATE unconditionally overwrites `setBooking((cur) => ({ ...cur, ...p.new }))` without checking `pendingTargetRef.current`. Stale server status snaps UI backwards. Concrete fix designed.
  5. Offline start code label: `job-detail-client.tsx:1300` displays offline notice; recommended aligning copy to canonical `"Code will be checked when you're back online"`. Dead-letter store UI (lines 1131–1184) provides complete retry/discard interface.
  6. Copy fixes verified: `app/offline/page.tsx:16` and `public/offline.html:145` are updated in working tree. Android assets and build scripts are development-sync compliant.
- **Unexplored areas**: Milestone 2 (centralized network client `lib/net.ts`), Milestone 3 (idempotent offer acceptance and queued cash confirmation).

## Key Decisions Made
- Confirmed client-side outbox design is solid but requires: (a) fixing the realtime merge bug at `job-detail-client.tsx:456`, (b) introducing `apps/provider/lib/storage.ts` for early persistent storage registration and key normalization, (c) canonical copy alignment on the offline start code label.

## Artifact Index
- DISPATCH.md — Incoming dispatch record
- progress.md — Liveness heartbeat
- BRIEFING.md — Working memory
- handoff.md — Comprehensive 5-component exploration report for Milestone 1 Worker
