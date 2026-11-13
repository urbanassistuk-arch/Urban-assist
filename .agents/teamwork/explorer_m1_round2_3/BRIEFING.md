# BRIEFING — 2026-11-02T08:19:00Z

## Mission
Investigate unshielded Firestore status stream callback in job-detail-client.tsx and Node DEP0190 warning in sync-android.mjs, and design exact patches for Milestone 1.

## 🔒 My Identity
- Archetype: explorer
- Roles: explorer, analyst
- Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\
- Original parent: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Milestone: milestone1

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Do NOT modify any source code files
- Document full findings, exact line numbers, verified behavior, and recommended code changes in handoff.md
- Use send_message to report completion to parent ff928ccc-9e91-43ee-bcee-67f1ca13416e

## Current Parent
- Conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e
- Updated: 2026-11-02T08:19:00Z

## Investigation State
- **Explored paths**:
  - `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 440-540)
  - `apps/provider/scripts/sync-android.mjs` (lines 1-26)
  - `apps/provider/lib/outbox.ts` (lines 245-285)
  - `packages/integrations/src/firebase/status-client.ts` (lines 1-49)
  - `tests/e2e-provider-apk/adversarial-milestone1.test.ts` (lines 490-550)
  - `apps/provider/lib/job-detail.test.tsx` (lines 50-100, 270-320)
- **Key findings**:
  - `job-detail-client.tsx:514-522` directly overwrites `status: latest.status` without checking `pendingTargetRef.current` or `isAtOrPastStatus`, whereas Supabase Realtime (lines 459-468) protects against stale replication.
  - `sync-android.mjs:12` invokes `spawn('npx', ['cap', 'sync', 'android'], { shell: true })`. Passing an args array with `shell: true` triggers Node `DEP0190`. Passing `shell: false` with batch scripts on Windows triggers `EINVAL` due to CVE-2024-27980. The clean solutions are: (A) `spawn('npx cap sync android', { shell: true, ... })` without an args array, or (B) direct node execution of `@capacitor/cli/bin/capacitor` via `process.execPath` with `shell: false`.
- **Unexplored areas**: None; all task objectives explored and verified.

## Key Decisions Made
- Formulated exact patch for `job-detail-client.tsx:514-522` matching the Supabase Realtime guard.
- Formulated two concrete cross-platform implementations for `sync-android.mjs` to eliminate DEP0190 without breaking Windows execution.

## Artifact Index
- DISPATCH.md — incoming dispatch instructions
- BRIEFING.md — persistent situational awareness index
- progress.md — liveness heartbeat
- handoff.md — structured 5-component handoff report
