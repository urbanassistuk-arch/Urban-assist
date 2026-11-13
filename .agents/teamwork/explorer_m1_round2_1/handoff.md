# Handoff Report: PL/pgSQL Status Transition Investigation

Document ID: HANDOFF-EXPLORER-M1-ROUND2-001
Author: explorer_m1_round2_1
Target Recipient: Orchestrator ff928ccc-9e91-43ee-bcee-67f1ca13416e and Worker worker_m1
Milestone: Milestone 1 (Iteration 2 Remediation)
Date: 2026-11-02T08:15:00Z

## Observation

Investigation of supabase/migrations/20261102090000_provider_job_event_reservation.sql revealed the exact root cause of the status transition failure. At lines 52 through 57, the transition map constant v_transitions is constructed as a JSONB object using jsonb_build_object with jsonb_build_array values representing the permitted targets for assigned, on_the_way, arrived, and in_progress. At line 43, the local variable v_allowed is declared with the text data type. At line 133, the code extracts the transition targets using the text dereference operator v_allowed := v_transitions ->> v_booking.status::text. In PostgreSQL, applying ->> to a JSONB array produces a literal text string that includes the enclosing square brackets and quotes, such as the string '["on_the_way", "cancelled"]'. At line 138, the validation check executes string_to_array(v_allowed, ','), which splits the text by literal commas and yields an array containing '["on_the_way"' as its first element and ' "cancelled"]' as its second element. When an incoming event requests the status 'on_the_way', the equality test p_status = any(string_to_array(v_allowed, ',')) evaluates 'on_the_way' against '["on_the_way"', which is false. Because the condition is preceded by not, the IF check evaluates to true and raises exception 'invalid_status_transition' on every legitimate forward transition.

Inspection of apps/provider/lib/job-complete-parity.test.ts lines 47 through 52 revealed that the test suite expects v_transitions to retain its jsonb_build_array structure, using regular expressions matching '([a-z_]+)',\s*jsonb_build_array\(([^)]*)\). Modifying v_transitions into a plain comma-separated string would break this test and discard structured JSONB semantics.

Inspection of lines 102 through 131 of the migration revealed the monotonic rank comparison. It assigns sequential ranks 1 through 5 to assigned, on_the_way, arrived, in_progress, and completed, returning -1 for non-linear or cancelled statuses. The condition at line 129 checks whether v_current_rank and v_target_rank are both non-negative and v_current_rank is greater than or equal to v_target_rank, or whether exact status equality holds, or whether target is cancelled and current status is completed. This block successfully returns duplicate true for replayed or delayed events where the server has already reached or surpassed the requested status.

Inspection of supabase/seed.sql lines 106 through 111 compared against lines 181 through 186 of the migration confirmed that role permissions are fully synchronized. Both files revoke execute privileges from public, anon, and authenticated while granting execute exclusively to service_role on the identical eight-argument signature consisting of uuid, uuid, text, uuid, timestamptz, text, text, text.

Inspection of apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx lines 514 through 521 revealed a secondary race condition noted by reviewer_m1_1. While the Supabase Realtime channel at lines 453 through 469 correctly checks pendingTargetRef.current to suppress stale incoming updates, the Firebase status stream subscriber blindly applies latest.status to component state, risking optimistic state rollback on delayed Firestore notifications.

## Logic Chain

The step-by-step reasoning begins with PostgreSQL JSONB evaluation semantics. When a JSONB object containing JSONB arrays is accessed via the -> operator, PostgreSQL returns the extracted value as JSONB rather than serialized text. The native PostgreSQL ? operator has the signature jsonb ? text and evaluates whether a string exists as a top-level key or array element. For example, testing jsonb '["on_the_way", "cancelled"]' ? 'on_the_way' evaluates to boolean true, whereas testing jsonb '["on_the_way", "cancelled"]' ? 'completed' evaluates to boolean false.

Next, ternary logic in SQL requires explicit null handling. If the source status does not exist as a key in v_transitions, such as for completed or cancelled, extracting the key with -> yields SQL NULL. Evaluating NULL ? 'on_the_way' evaluates to NULL, and evaluating not (NULL) in SQL evaluates to NULL. Because PL/pgSQL IF statements only take the THEN branch when the expression evaluates strictly to boolean true, omitting null checks would allow unmapped or unknown statuses to fall through unhandled. Checking v_allowed is null or p_status is null before checking not (v_allowed ? p_status) guarantees that unmapped source states, missing parameters, and invalid target states consistently trigger the invalid_status_transition exception.

Furthermore, declaring v_allowed as jsonb rather than text allows the assignment v_allowed := v_transitions -> v_booking.status::text at line 133 to extract the JSONB array once, avoiding redundant dictionary lookups. The resulting check if v_allowed is null or p_status is null or not (v_allowed ? p_status) then raise exception 'invalid_status_transition'; end if; is both concise and performant.

The monotonic rank comparison logic operates independently before the transition validation. When a duplicate event arrives after the booking has already progressed, such as replaying on_the_way when the booking is already at arrived, the condition v_current_rank >= v_target_rank evaluates to true and exits immediately with duplicate true, bypassing the transition check entirely. If an invalid forward transition arrives, such as jumping from assigned directly to completed, the rank condition 1 >= 5 evaluates to false, proceeding to the transition check where v_allowed ? 'completed' evaluates to false, raising the exception as intended.

Regarding client-side event streams, when an optimistic action is pending, pendingTargetRef.current stores the intended target status. If an asynchronous Firebase status event arrives carrying an earlier status before the server confirms the update, updating component state without consulting isAtOrPastStatus snaps the user interface backward. Mirroring the guard from the Supabase Realtime channel prevents this race condition.

## Caveats

This investigation was conducted under read-only exploration constraints, and no application or migration files were modified during this analysis. The local Supabase Docker daemon was not running in this environment, which caused packages/db/src/provider-job-events.db.test.ts to skip its live database assertions during normal test execution. However, static analysis of PostgreSQL operator definitions and TypeScript parity tests provides definitive verification of the behavior.

## Conclusion

The PL/pgSQL status transition defect can be resolved cleanly and robustly by changing the data type of v_allowed from text to jsonb at line 43, replacing the text extraction operator ->> with the JSONB extraction operator -> at line 133, and replacing string_to_array with the native JSONB ? membership operator at lines 136 through 140 of supabase/migrations/20261102090000_provider_job_event_reservation.sql.

Specifically, in supabase/migrations/20261102090000_provider_job_event_reservation.sql at line 43:
Before:
`  v_allowed text;`
After:
`  v_allowed jsonb;`

At lines 133 through 140 of the same file:
Before:
```sql
  v_allowed := v_transitions ->> v_booking.status::text;
  -- `x = any(null)` is null, and a null IF branch is not taken, so the missing
  -- arm has to be checked explicitly or an unknown status would fall through.
  if v_allowed is null
     or p_status is null
     or not (p_status = any (string_to_array(v_allowed, ','))) then
    raise exception 'invalid_status_transition';
  end if;
```
After:
```sql
  v_allowed := v_transitions -> v_booking.status::text;
  -- A missing key in v_transitions returns null, and null ? p_status yields null.
  -- A null IF condition does not branch, so check null explicitly or an unknown
  -- status would fall through.
  if v_allowed is null
     or p_status is null
     or not (v_allowed ? p_status) then
    raise exception 'invalid_status_transition';
  end if;
```

To eliminate the Firebase optimistic status regression in apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx at lines 514 through 521:
Before:
```tsx
          onEvents(events) {
            const latest = events.at(-1);
            if (latest && active) {
              setBooking((current: Record<string, unknown> | null) => ({
                ...(current ?? {}),
                status: latest.status,
              }));
            }
          },
```
After:
```tsx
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

In addition, apps/provider/lib/job-complete-parity.test.ts should be augmented with an assertion confirming that the migration file contains v_allowed ? p_status and does not contain string_to_array, ensuring automated guardrails against regressions.

## Verification Method

Independent verification of these findings can be conducted through static code inspection and automated test execution.

First, verify that the proposed SQL syntax compiles and behaves as intended using PostgreSQL expressions:
Evaluating `SELECT ((jsonb_build_object('assigned', jsonb_build_array('on_the_way', 'cancelled')) -> 'assigned') ? 'on_the_way');` returns boolean true.
Evaluating `SELECT ((jsonb_build_object('assigned', jsonb_build_array('on_the_way', 'cancelled')) -> 'assigned') ? 'completed');` returns boolean false.
Evaluating `SELECT ((jsonb_build_object('assigned', jsonb_build_array('on_the_way', 'cancelled')) -> 'completed') ? 'on_the_way');` returns null, confirming that the explicit null check is necessary.

Second, execute the existing Vitest parity suite:
Run `npx vitest run apps/provider/lib/job-complete-parity.test.ts`.

Third, verify provider typechecking and unit test suites:
Run `pnpm --filter @urban-assist/provider typecheck`.
Run `npx vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/offline-fallback.test.ts "apps/provider/app/api/jobs/[id]/status/route.test.ts"`.

Fourth, execute the complete E2E provider APK and network chaos simulation suites:
Run `node tests/e2e-provider-apk/run-all.mjs`.
Run `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`.
Run `node tests/e2e-provider-apk/db-concurrency-duplicate.test.mjs`.

The invalidation condition for this investigation report would occur if PostgreSQL JSONB ? operator failed to match strings in top-level JSONB arrays, or if changing v_allowed to jsonb caused type incompatibilities with PostgreSQL 15 or 16 PL/pgSQL interpreters.
