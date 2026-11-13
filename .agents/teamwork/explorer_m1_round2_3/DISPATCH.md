## 2026-11-02T08:10:47Z
From: ff928ccc-9e91-43ee-bcee-67f1ca13416e
Priority: MESSAGE_PRIORITY_HIGH

You are explorer_m1_round2_3, a read-only exploration agent.
Working directory: c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\
Parent conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e

You MUST read the authoritative user request first:
`c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
And the master project plan:
`c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`

### Task Objective
Milestone 1 Iteration 1 review and adversarial challenge identified two client issues:
1. **Unshielded Firestore Status Stream Callback**:
   - In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`, `subscribeToBookingStatus` `onEvents` callback directly sets status:
     `setBooking(current => ({ ...(current ?? {}), status: latest.status }));`
   - Unlike the Supabase Realtime channel at lines 453–469 (which checks `pendingTargetRef.current` and `isAtOrPastStatus`), the Firestore callback does NOT guard against stale incoming events. Delayed Firestore events arriving during an optimistic swipe clobber the UI back to an older status and prematurely dismiss the queued badge.
   - Requirement from `ORIGINAL_REQUEST.md:22`: "Realtime status listeners must ignore incoming events older than pending local outbox entries for that booking."
2. **Node DEP0190 Warning in Android Sync Script**:
   - In `apps/provider/scripts/sync-android.mjs:12`, executing `spawn('npx', ['cap', 'sync', 'android'], { shell: true })` emits Node deprecation warning `DEP0190`.

Investigate `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` and `apps/provider/scripts/sync-android.mjs` to:
1. Map the exact changes required in `job-detail-client.tsx:514-522` so that the Firestore stream uses the same optimistic guard (`pendingTargetRef.current` and `isAtOrPastStatus`) as Supabase Realtime.
2. Review `tests/e2e-provider-apk/adversarial-milestone1.test.ts:494-544` where this race condition is tested.
3. Determine how `sync-android.mjs` can invoke `cap sync android` cross-platform without triggering `DEP0190` (e.g. `npx.cmd` on Windows with `shell: false`, or `execFileSync`).

### Constraints
- READ-ONLY investigation: do NOT modify any source code files.
- Document full findings, exact line numbers, verified behavior, and recommended code changes for the implementation worker in `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`.
- Use send_message to report completion to parent `ff928ccc-9e91-43ee-bcee-67f1ca13416e`.
