## 2026-11-02T08:22:30Z

[Message] timestamp=2026-11-02T08:22:30Z sender=ff928ccc-9e91-43ee-bcee-67f1ca13416e priority=MESSAGE_PRIORITY_HIGH content=You are worker_m1_it2, the implementation worker for Milestone 1 Iteration 2 (P0 Outbox Reliability & Atomic Event Reservation).
Working directory: c:\workspace\urban-assist\.agents\teamwork\worker_m1_it2\
Parent conversation ID: ff928ccc-9e91-43ee-bcee-67f1ca13416e

You MUST read the authoritative user request first:
`c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
And the master project plan:
`c:\workspace\urban-assist\.agents\teamwork\PROJECT.md`

### MANDATORY INTEGRITY WARNING

DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

### Investigation Reports to Read

Three specialized Explorers have thoroughly investigated the issues from Iteration 1 and provided exact code blueprints:

1. `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_1\handoff.md`
2. `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_2\handoff.md`
3. `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_round2_3\handoff.md`

### File Write Ownership

You exclusively own and may edit the following files:

- `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- `apps/provider/lib/outbox.ts`
- `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
- `apps/provider/scripts/sync-android.mjs`
- `apps/provider/lib/outbox.test.ts`
- `apps/provider/lib/job-complete-parity.test.ts`
- `tests/e2e-provider-apk/adversarial-milestone1.test.ts`

### Tasks to Implement

1. **PL/pgSQL JSONB Array Membership Operator Fix** in `supabase/migrations/20261102090000_provider_job_event_reservation.sql`:
   - Change `v_allowed text;` to `v_allowed jsonb;` (line 43).
   - In lines 133–140, replace `v_allowed := v_transitions ->> v_booking.status::text` and `string_to_array` with native JSONB extraction and membership:

     ```sql
     v_allowed := v_transitions -> v_booking.status::text;
     if v_allowed is null
        or p_status is null
        or not (v_allowed ? p_status) then
       raise exception 'invalid_status_transition';
     end if;
     ```

   - Update `apps/provider/lib/job-complete-parity.test.ts` to assert that the migration uses `v_allowed ? p_status` and does not use `string_to_array`.

2. **FIFO Queue Ordering Preservation on Requeue** in `apps/provider/lib/outbox.ts`:
   - In `requeueDead` (lines 548–557), do not append with `index.push(...)`.
   - Instead, find the first existing entry for that `booking_id` via `const firstIndex = index.findIndex(item => item.booking_id === meta.booking_id)`.
   - If `firstIndex !== -1`, splice before it (`index.splice(firstIndex, 0, requeuedMeta)`). Otherwise append (`index.push(requeuedMeta)`).
   - Add the 2 unit tests from `explorer_m1_round2_2/handoff.md` into `apps/provider/lib/outbox.test.ts`.
   - Update scenario 1.4 in `tests/e2e-provider-apk/adversarial-milestone1.test.ts:248-255` to assert FIFO order: `expect(seenReplay[0].id).toBe('a1'); expect(seenReplay[1].id).toBe('a2');`.

3. **Firestore Status Stream Optimistic Guard** in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`:
   - In lines 514–522 (`subscribeToBookingStatus` `onEvents` callback), guard incoming `latest.status` with `pendingTargetRef.current` and `isAtOrPastStatus(latest.status, target)`, matching lines 453–469:

     ```typescript
     onEvents(events) {
       const latest = events.at(-1);
       if (!latest || !active || typeof latest.status !== 'string') return;
       const target = pendingTargetRef.current;
       if (target && !isAtOrPastStatus(latest.status, target)) {
         setBooking((cur: any) => ({ ...(cur ?? {}), queued: true }));
         return;
       }
       pendingTargetRef.current = null;
       setBooking((current: Record<string, unknown> | null) => ({
         ...(current ?? {}),
         status: latest.status,
         queued: false,
       }));
     },
     ```

4. **Android Sync Script Warning DEP0190 Cleanup** in `apps/provider/scripts/sync-android.mjs`:
   - Eliminate Node `DEP0190` warning per `explorer_m1_round2_3/handoff.md` by passing command string `spawn('npx cap sync android', { shell: true, stdio: 'inherit' })`.

### Required Verification Runs

Run and document results for:

- `pnpm --filter @urban-assist/provider typecheck`
- `npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-complete-parity.test.ts apps/provider/lib/offline-fallback.test.ts apps/provider/app/api/jobs/[id]/status/route.test.ts`
- `npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts`
- `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`
- `node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`
- `node tests/e2e-provider-apk/run-all.mjs`
- `npx vitest run apps/provider/`
- `node apps/provider/scripts/sync-android.mjs development`

### Completion Criteria

Write your complete handoff report to `c:\workspace\urban-assist\.agents\teamwork\worker_m1_it2\handoff.md` and send a completion message to parent `ff928ccc-9e91-43ee-bcee-67f1ca13416e`.
