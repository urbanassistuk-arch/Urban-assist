# Milestone 1 Investigation & Architecture Report: Server-Side RPC, Migrations, Access Control, and Route Integration

**Document ID**: `M1-SERVER-RPC-INVESTIGATION-001`  
**Agent**: `explorer_m1_2`  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_2\`  
**Date**: 2026-11-02T07:38:00Z  

---

## 1. Observation

### 1.1 Atomic Event Reservation & Status Check in `apply_provider_job_event`
- **File**: `supabase/migrations/20261102090000_provider_job_event_reservation.sql`
- **Function Signature** (lines 24–38):
  ```sql
  create or replace function public.apply_provider_job_event(
    p_booking_id uuid,
    p_provider_id uuid,
    p_status text,
    p_client_event_id uuid default null,
    p_occurred_at timestamptz default now(),
    p_cancellation_reason text default null,
    p_start_code text default null,
    p_completion_report text default null
  ) returns jsonb
  language plpgsql security definer set search_path = ''
  ```
- **Row-Level Serialization** (lines 60–63):
  ```sql
  select * into v_booking
  from public.bookings b
  where b.id = p_booking_id
  for update;
  ```
  The row lock on `bookings` is taken before any event reservation or state check. Two deliveries for the same booking serialize sequentially on this lock.
- **Event ID Reservation** (lines 72–98):
  ```sql
  if p_client_event_id is not null then
    insert into public.provider_job_events (
      client_event_id, booking_id, provider_id, status, occurred_at
    )
    values (
      p_client_event_id, p_booking_id, p_provider_id, p_status, v_occurred_at
    )
    on conflict (client_event_id) do nothing
    returning client_event_id into v_claimed;

    if v_claimed is null then
      select * into v_claim
      from public.provider_job_events
      where client_event_id = p_client_event_id;

      if v_claim.booking_id is distinct from p_booking_id
         or v_claim.provider_id is distinct from p_provider_id then
        raise exception 'client_event_scope_mismatch';
      end if;

      return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
    end if;
  end if;
  ```
- **The Critical Bug at Line 103** (lines 100–105):
  ```sql
  -- Already where the event wanted to go. This is the lost-response case: the
  -- first delivery applied, the reply never arrived, the outbox replays. Report
  -- success so the client can clear it, and do nothing else.
  if v_booking.status::text = p_status then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;
  ```
  - **Direct Defect**: Line 103 only checks `v_booking.status::text = p_status` (exact string equality).
  - **Defect Impact**: If `v_booking.status` has already progressed further in the forward lifecycle (e.g. server is `arrived`, `in_progress`, or `completed`), and the client replays an earlier event (such as `on_the_way` after an offline queue replay or reconnection), line 103 evaluates to `false`. Execution then falls through to transition validation at line 107:
    ```sql
    v_allowed := v_transitions ->> v_booking.status::text;
    if v_allowed is null
       or p_status is null
       or not (p_status = any (string_to_array(v_allowed, ','))) then
      raise exception 'invalid_status_transition';
    end if;
    ```
    For `v_booking.status = 'arrived'`, `v_allowed` is `['in_progress', 'cancelled']`. Because `'on_the_way'` is not in `v_allowed`, the RPC raises exception `'invalid_status_transition'`, rolling back the transaction and causing the server to return HTTP 400.
  - **Contradiction with Requirement R1**: `ORIGINAL_REQUEST.md` line 20 explicitly dictates:
    > "The server must reserve event identifiers atomically (`INSERT INTO provider_job_events ... ON CONFLICT DO NOTHING RETURNING`) within the same transaction/RPC as the status transition, **returning an ok duplicate response if the booking has already reached or passed the target status**."

### 1.2 Status Ordering Hierarchy in Domain & Outbox
- **Domain Mapping** (`packages/domain/src/bookings/job-status.ts` lines 13–18):
  ```typescript
  export const JOB_STATUS_TRANSITIONS: Record<string, string[]> = {
    assigned: ['on_the_way', 'cancelled'],
    on_the_way: ['arrived', 'cancelled'],
    arrived: ['in_progress', 'cancelled'],
    in_progress: ['completed'],
  };
  ```
- **Client Outbox Hierarchy** (`apps/provider/lib/outbox.ts` lines 244–263):
  ```typescript
  const STATUS_RANK: Record<string, number> = {
    pending_match: 0,
    unmatched: 0,
    assigned: 1,
    on_the_way: 2,
    arrived: 3,
    in_progress: 4,
    completed: 5,
  };

  export function isAtOrPastStatus(current: string, target: string): boolean {
    if (current === target) return true;
    if (target === 'cancelled') return current === 'completed';
    return (STATUS_RANK[current] ?? -1) >= (STATUS_RANK[target] ?? Number.POSITIVE_INFINITY);
  }
  ```
  The linear lifecycle follows: `assigned` (1) < `on_the_way` (2) < `arrived` (3) < `in_progress` (4) < `completed` (5).

### 1.3 Start Code Verification, Attempt Counting & Rollback Behavior
- **RPC Invocation** (`supabase/migrations/20261102090000_provider_job_event_reservation.sql` lines 122–132):
  ```sql
  if p_status = 'in_progress' then
    if p_start_code is null or p_start_code !~ '^\d{4}$' then
      raise exception 'start_code_required';
    end if;
    v_verification := public.verify_booking_start_code(
      p_booking_id, p_provider_id, p_start_code
    );
    if v_verification is distinct from 'verified' then
      raise exception '%', coalesce(v_verification, 'invalid_start_code');
    end if;
  end if;
  ```
- **Verification Function** (`supabase/migrations/0019_edge_function_workflows.sql` lines 101–164):
  - Function `public.verify_booking_start_code(p_booking_id uuid, p_provider_id uuid, p_code text)` locks row in `booking_start_codes` `FOR UPDATE`.
  - Verifies: `code !~ '^\d{4}$'`, provider match, booking state = `'arrived'`, `consumed_at is null`, `expires_at > now()`, and `attempt_count < max_attempts`.
  - Increments `attempt_count = attempt_count + 1`.
  - Returns `'verified'` if code matches, else `'invalid_start_code'` (or `'start_code_expired'`, `'too_many_attempts'`, etc.).
- **Transaction Rollback Semantics**:
  - When `v_verification != 'verified'`, `apply_provider_job_event` executes `raise exception '%', coalesce(v_verification, 'invalid_start_code')`.
  - This exception aborts the entire PostgreSQL transaction.
  - Crucially, aborting rolls back the `INSERT INTO provider_job_events`, leaving `client_event_id` unreserved and available for re-entry when the technician enters the correct code.
  - Brute-force guess protection is maintained at the network edge via Redis in `apps/provider/app/api/jobs/[id]/status/route.ts` line 59:
    ```typescript
    const { success } = await otpPhoneRateLimit().limit(`job-start:${user.id}:${params.id}`);
    if (!success) return NextResponse.json({ error: 'too_many_attempts' }, { status: 429 });
    ```
    This bounds guesses to 5 attempts per 15 minutes before the database RPC is reached.

### 1.4 Access Controls & `seed.sql` Grant Mirroring
- **Migration Grants** (`supabase/migrations/20261102090000_provider_job_event_reservation.sql` lines 155–160):
  ```sql
  revoke all on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) from public, anon, authenticated;
  grant execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) to service_role;
  ```
- **Seed Baseline Mirror** (`supabase/seed.sql` lines 106–111):
  ```sql
  revoke execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) from public, anon, authenticated;
  grant execute on function public.apply_provider_job_event(
    uuid, uuid, text, uuid, timestamptz, text, text, text
  ) to service_role;
  ```
  Both files explicitly revoke privileges from `public`, `anon`, and `authenticated` before granting execute to `service_role`. This neutralizes hosted Supabase default ACLs which auto-grant execute to public.
- **Column-Granted Tables Guardrail**:
  `public.profiles` and `public.chef_bookings` are subject to strict column-level SELECT grants in `seed.sql`. `apply_provider_job_event` does not query `profiles` or `chef_bookings`. Inside the RPC, `select * into v_booking from public.bookings` runs under `security definer` (as table owner `postgres`), avoiding 42501 column grant rejections.

### 1.5 Route Handler Duplicate Interception in `apps/provider/app/api/jobs/[id]/status/route.ts`
- Lines 81–114:
  ```typescript
  if (!duplicate) {
    try {
      await appendBookingStatus({
        booking_id: booking.id,
        customer_id: booking.customer_id,
        provider_id: booking.provider_id,
        status: booking.status,
        actor_id: user.id,
        actor_role: 'provider',
        source: 'provider',
      });
    } catch (err) { ... }

    if (booking.customer_id) {
      await admin.from('notifications').insert({ ... });
    }
  }

  return NextResponse.json(duplicate ? { ...booking, duplicate: true } : booking);
  ```
- **Observed Behavior**: When `duplicate === true`, `status/route.ts`:
  1. Skips Firestore status history generation (`appendBookingStatus`).
  2. Skips customer push notification generation (`notifications.insert`).
  3. Returns HTTP 200 with `{ ...booking, duplicate: true }`.

---

## 2. Logic Chain

```
[Observation 1.1: Line 103 in 20261102090000 tests exact equality: v_booking.status::text = p_status]
                                  │
                                  ▼ (Step 1)
If a booking is already at 'arrived' or 'in_progress', and an offline 'on_the_way' event is delivered,
line 103 evaluates to false.
                                  │
                                  ▼ (Step 2)
[Observation 1.1: Transition map v_transitions enforces monotonic forward progression]
Because 'on_the_way' is not in v_transitions for 'arrived', the RPC raises 'invalid_status_transition',
causing a transaction rollback and returning HTTP 400.
                                  │
                                  ▼ (Step 3)
[Observation 1.2: Requirement R1 mandates duplicate: true when booking is at OR past target status]
To prevent stranded outbox events and false dead-lettering, apply_provider_job_event must compare
the linear status ranks (assigned: 1, on_the_way: 2, arrived: 3, in_progress: 4, completed: 5).
                                  │
                                  ▼ (Step 4)
When v_current_rank >= v_target_rank, the RPC immediately returns { booking: to_jsonb(v_booking), duplicate: true }.
                                  │
                                  ▼ (Step 5)
[Observation 1.5: status/route.ts intercepts duplicate: true]
status/route.ts receives duplicate: true, bypasses Firestore status appending and notification inserts,
and responds with HTTP 200 { ...booking, duplicate: true }, allowing client OutboxReplayer to clear the item.
```

---

## 3. Caveats

1. **Applied Migration Immutability**: All migrations timestamped `< 20261102090000` (133 migrations) are committed and immutable. The file `supabase/migrations/20261102090000_provider_job_event_reservation.sql` is untracked in git and designated specifically for Milestone 1; it is the approved target for this fix.
2. **Terminal Status Cancelled**:
   - `cancelled` is not part of the forward linear rank (`-1` or not in 1..5).
   - If `v_booking.status = 'cancelled'` and `p_status = 'cancelled'`, `v_booking.status::text = p_status` returns duplicate: true.
   - If `v_booking.status = 'completed'` and `p_status = 'cancelled'`, the job has already finished; treating this as at-or-past (`duplicate: true`) matches `outbox.ts:261` (`if (target === 'cancelled') return current === 'completed'`).
   - If `v_booking.status = 'cancelled'` and client replays forward statuses (`on_the_way`, `arrived`, `in_progress`), it must NOT be treated as duplicate: it must raise `invalid_status_transition` so the outbox moves it to dead-letter store to alert the technician that the booking was cancelled.
3. **Local Supabase Test Dependency**: `packages/db/src/provider-job-events.db.test.ts` skips execution if local Supabase is offline (`describe.skipIf(!reachable)`). Database assertions in CI/local dev require `supabase start` or Docker PostgreSQL.

---

## 4. Conclusion & Actionable Fix Recommendations

### 4.1 Exact SQL Fix for `supabase/migrations/20261102090000_provider_job_event_reservation.sql`

In `supabase/migrations/20261102090000_provider_job_event_reservation.sql`:

1. **Add rank variables to `declare` block**:
```sql
  v_current_rank integer;
  v_target_rank integer;
```

2. **Replace lines 100–105** (the existing status check):
```sql
<<<<
  -- Already where the event wanted to go. This is the lost-response case: the
  -- first delivery applied, the reply never arrived, the outbox replays. Report
  -- success so the client can clear it, and do nothing else.
  if v_booking.status::text = p_status then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;
====
  -- Status ordering for linear provider lifecycle:
  -- assigned (1) < on_the_way (2) < arrived (3) < in_progress (4) < completed (5).
  v_current_rank := case v_booking.status::text
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  v_target_rank := case p_status
    when 'assigned' then 1
    when 'on_the_way' then 2
    when 'arrived' then 3
    when 'in_progress' then 4
    when 'completed' then 5
    else -1
  end;

  -- Already where the event wanted to go, or past it. This is the lost-response
  -- or offline replay case: the booking already reached or passed the target
  -- status (e.g. server is at 'arrived' or 'in_progress', and client replays
  -- 'on_the_way'). Report duplicate: true so the client can clear the outbox entry,
  -- and do nothing else.
  if (v_booking.status::text = p_status)
     or (p_status = 'cancelled' and v_booking.status::text = 'completed')
     or (v_current_rank >= 0 and v_target_rank >= 0 and v_current_rank >= v_target_rank) then
    return jsonb_build_object('booking', to_jsonb(v_booking), 'duplicate', true);
  end if;
>>>>
```

### 4.2 Database Unit Test Enhancement (`packages/db/src/provider-job-events.db.test.ts`)
Add a new test case inside `describe.skipIf(!reachable)('apply_provider_job_event idempotency (local Supabase)')`:

```typescript
  it('reports duplicate:true if the booking has already passed the target status', async () => {
    const booking = await makeAssignedBooking();
    const event1 = crypto.randomUUID();
    const event2 = crypto.randomUUID();

    // 1. Advance to on_the_way
    const res1 = await applyEvent(booking, event1, 'on_the_way');
    expect(res1.error).toBeNull();
    expect((res1.data as any).duplicate).toBe(false);

    // 2. Advance to arrived
    const res2 = await applyEvent(booking, event2, 'arrived');
    expect(res2.error).toBeNull();
    expect((res2.data as any).duplicate).toBe(false);
    expect((res2.data as any).booking.status).toBe('arrived');

    // 3. Replay on_the_way when booking is already at arrived -> must report duplicate:true
    const event3 = crypto.randomUUID();
    const replayPassed = await applyEvent(booking, event3, 'on_the_way');
    expect(replayPassed.error).toBeNull();
    expect((replayPassed.data as any).duplicate).toBe(true);
    expect((replayPassed.data as any).booking.status).toBe('arrived');
  });
```

### 4.3 Route Handler Unit Test Enhancement (`apps/provider/app/api/jobs/[id]/status/route.test.ts`)
Add a test asserting that when `applyProviderJobEvent` returns `duplicate: true` for an already-advanced booking, the route returns HTTP 200 with `duplicate: true` and skips fan-out:

```typescript
  it('returns HTTP 200 with duplicate: true when booking is already past target status', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, status: 'arrived', customer_id: 'cust-1' },
      duplicate: true,
    });

    const res = await patch({
      status: 'on_the_way',
      client_event_id: EVENT_ID,
      occurred_at: new Date().toISOString(),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: JOB_ID, status: 'arrived', duplicate: true });
    expect(insert).not.toHaveBeenCalled();
    expect(appendBookingStatus).not.toHaveBeenCalled();
  });
```

---

## 5. Verification Method

### 5.1 Static Parity & Code Inspection
1. **Verify Static Parity Test**:
   ```bash
   npx vitest run apps/provider/lib/job-complete-parity.test.ts
   ```
   *Expected Result*: 4/4 passing tests. Confirms `apply_provider_job_event` transition map matches `@urban-assist/domain/job-status`.

2. **Verify Route Handler Unit Tests**:
   ```bash
   npx vitest run apps/provider/app/api/jobs/[id]/status/route.test.ts
   ```
   *Expected Result*: 8/8 passing tests.

3. **Verify Outbox Replay Classifier Tests**:
   ```bash
   npx vitest run apps/provider/lib/outbox.test.ts
   ```
   *Expected Result*: 25/25 passing tests.

4. **Verify Database Idempotency Test (with local Supabase)**:
   ```bash
   npx vitest run packages/db/src/provider-job-events.db.test.ts
   ```
   *Expected Result*: 8/8 passing tests (including new `passed target status` test).

### 5.2 Invalidation Conditions
- Any edit to migrations `< 20261102090000`.
- Alteration of role revocations in `seed.sql` or migration (must name `public, anon, authenticated`).
- Modifying `v_transitions` map in a way that diverges from `JOB_STATUS_TRANSITIONS` in `job-status.ts`.
- Allowing `cancelled` to transition from `in_progress` or `completed`.
