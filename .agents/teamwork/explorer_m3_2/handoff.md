# Milestone 3 Exploration Report: Features 13 & 14 (Queued Cash Confirmation, Availability, Chat, and Reviews)

## Observation

1. **Cash Confirmation Route and Domain Implementation**:
   - In `apps/provider/app/api/cash-confirm/route.ts` (lines 13–27):
     ```ts
     const Schema = z.object({ booking_id: z.string().uuid() });
     export async function POST(req: NextRequest) {
       ...
       const parsed = Schema.safeParse(await req.json());
       ...
       await confirmCashPayment(await getSupabaseServer(), createServiceRole(), {
         bookingId: parsed.data.booking_id,
         userId: user.id,
       });
       return NextResponse.json({ ok: true });
     }
     ```
     The route schema currently accepts only `booking_id`. It does not accept `client_event_id`, `idempotency_key`, or `amount_pence`, and returns only `{ ok: true }` without duplicate detection.
   - In `packages/domain/src/bookings/services/booking-service.ts` (lines 542–579):
     ```ts
     export interface ConfirmCashPaymentInput {
       bookingId: string;
       userId: string;
     }
     export async function confirmCashPayment(
       db: SupabaseClient,
       admin: SupabaseClient,
       input: ConfirmCashPaymentInput,
     ): Promise<void> {
       const { data: payment } = await db
         .from('payments')
         .select('id, booking_id, method, status, bookings!inner(customer_id, provider_id)')
         .eq('booking_id', input.bookingId)
         .single();
       if (!payment) throw new Error('payment_not_found');
       const b = (payment as any).bookings;
       if (input.userId !== b.customer_id && input.userId !== b.provider_id) {
         throw new Error('forbidden');
       }
       if (payment.method !== 'cash') throw new Error('not_cash');
       const { error: updateError } = await admin
         .from('payments')
         .update({ status: 'succeeded', cash_collected_at: new Date().toISOString() })
         .eq('id', payment.id);
       if (updateError) throw new Error(updateError.message);
       track(admin, input.userId, {
         type: 'cash.collected',
         payload: { booking_id: input.bookingId },
       });
     }
     ```
     The existing query already inspects `payment.status` and `payments` row. If `payment.status === 'succeeded'`, currently it executes an redundant update and does not signal whether it was a duplicate replay.
   - In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 753–778):
     ```ts
     async function confirmCash() {
       setBusy(true);
       setActionError(null);
       try {
         const res = await fetch('/api/cash-confirm', {
           method: 'POST',
           headers: { 'content-type': 'application/json' },
           body: JSON.stringify({ booking_id: id }),
         });
         if (!res.ok) { ... }
         setPayment((cur: any) => ({
           ...cur,
           status: 'succeeded',
           cash_collected_at: new Date().toISOString(),
         }));
       } catch (e: any) {
         setActionError(e.message);
       } finally {
         setBusy(false);
       }
     }
     ```
     Cash confirmation currently uses raw `fetch('/api/cash-confirm')`, does not generate a client event ID or idempotency key, does not use `netFetch`, and does not enqueue to `outbox` when offline or when a network error occurs.

2. **Availability Toggle Route and Client Call Site**:
   - In `apps/provider/app/api/online/route.ts` (lines 5–27):
     ```ts
     const Schema = z.object({
       online: z.boolean(),
     });
     export async function POST(req: NextRequest) {
       ...
       const { error } = await createServiceRole()
         .from('profiles')
         .update({ is_online: online, last_seen_at: new Date().toISOString() })
         .eq('id', user.id);
       if (error) return NextResponse.json({ error: error.message }, { status: 400 });
       return NextResponse.json({ ok: true, online });
     }
     ```
     The endpoint accepts only `{ online: boolean }`. It does not accept `client_event_id` or `occurred_at`, and there is no route at `/api/provider/availability`.
   - In `apps/provider/app/(app)/dashboard.tsx` (lines 80–100):
     `toggleOnline()` executes a raw `fetch('/api/online', { method: 'POST', body: JSON.stringify({ online: next }) })`. If offline, it merely shows `toast('Could not change your status', 'error')` and does not queue offline.

3. **Chat Messages Route, Domain Service, and Client Call Site**:
   - In `apps/provider/app/api/messages/route.ts` (lines 9–31):
     ```ts
     const Schema = z.object({
       booking_id: z.string().uuid(),
       content: z.string().trim().min(1).max(2000),
     });
     ...
     const message = await sendBookingMessage(createServiceRole(), {
       bookingId: parsed.data.booking_id,
       senderId: user.id,
       content: parsed.data.content,
     });
     ```
   - In `packages/domain/src/messages/services/message-service.ts` (lines 27–39):
     ```ts
     const { data: saved, error: messageError } = await admin
       .from('messages')
       .insert({ booking_id: booking.id, sender_id: input.senderId, content })
       .select('id, booking_id, sender_id, content, created_at')
       .single();
     ```
     The `messages` table schema in `supabase/migrations/0001_schema.sql` (line 228) defines `id uuid primary key default gen_random_uuid()`. When `sendBookingMessage` executes, passing a client-provided `id` (as `clientEventId`) directly into the `insert` call guarantees that replaying the same `client_event_id` hits primary key conflict `23505`, enabling atomic deduplication.
   - In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 1025–1043):
     `sendChatMessage()` uses raw `fetch('/api/messages')` without client event IDs or offline outbox fallback.

4. **Reviews Route, Domain Service, and Client Call Site**:
   - In `apps/provider/app/api/reviews/route.ts` (lines 8–39):
     ```ts
     const Schema = z.object({
       booking_id: z.string().uuid(),
       rating: z.number().int().min(1).max(5),
       comment: z.string().max(2000).optional().nullable(),
     });
     ...
     await submitReview(createServiceRole(), { ... });
     return NextResponse.json({ ok: true });
     ...
     const status = message === 'review_already_submitted' ? 409 : ...;
     return NextResponse.json({ error: message }, { status });
     ```
   - In `packages/domain/src/reviews/services/review-service.ts` (lines 33–45):
     `reviews` table has a composite unique constraint `unique (booking_id, direction)` (`0001_schema.sql:224`). On duplicate insertion, postgres raises `23505`, which throws `review_already_submitted`. The API route returns HTTP 409 Conflict.
     Because `classifyReply` in `outbox.ts` treats unhandled 409 responses as `needs_attention`, a replayed review currently moves to the dead letter queue instead of succeeding as a duplicate.
   - In `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` (lines 1000–1023):
     `submitCustomerReview()` uses raw `fetch('/api/reviews')` without outbox queueing.

5. **Outbox Structure in `apps/provider/lib/outbox.ts` and `apps/provider/components/outbox-replayer.tsx`**:
   - In `apps/provider/lib/outbox.ts` (lines 29–70):
     Currently only two entry kinds exist: `StatusEntry` (`kind: 'status'`) and `CompleteEntry` (`kind: 'complete'`).
     `OutboxEntry = StatusEntry | CompleteEntry`.
     `OutboxMeta.kind` is `'status' | 'complete'`.
   - In `apps/provider/components/outbox-replayer.tsx` (lines 56–117):
     `sendOutboxEntry(entry: OutboxEntry)` handles only `if (entry.kind === 'status')` and `else` (assumed complete). It does not know how to serialize or dispatch cash confirmations, availability updates, chat messages, or reviews.
   - In `tests/e2e-provider-apk/tier1-features.spec.ts` (lines 794–809):
     `const allowedOutboxActionTypes = ['status', 'cash', 'availability', 'chat', 'review', 'photo'];`
     This defines the exact set of action types required by the test harness.
   - In `tests/e2e-provider-apk/support/fixtures.ts` (lines 203–208):
     ```ts
     cashConfirm: {
       idempotency_key: 'e5f6a1b2-c3d4-4e5f-8a6b-7c8d9e0f1a2b',
       booking_id: 'book-elec-camden-5521',
       amount_pence: 8500,
       collected_at: '2026-11-02T11:05:00.000Z',
     }
     ```
   - In `tests/e2e-provider-apk/flaky-network-simulation.test.mjs` (lines 112–124):
     `confirmCash({ bookingId, idempotencyKey, amountPence })` returns `{ status: 200, data: { confirmed: true, duplicate: boolean } }`.

## Logic Chain

1. **Persistent Idempotency and Event Deduplication**:
   - Requirement R1 and R2 mandate that client actions generate a persistent UUIDv4 `client_event_id` before live network attempts, and reuse that exact identifier when queueing offline.
   - For cash confirmation, the persistent identifier is sent as both `idempotency_key` and `client_event_id`. On the server, `confirmCashPayment` checks `payments.status`. If `payments.status === 'succeeded'`, the payment has already been marked collected, so the server immediately returns `{ ok: true, confirmed: true, duplicate: true }`. In addition, inserting into `provider_job_events` with `status: 'cash_confirmed'` provides an atomic deduplication lock for concurrent worker requests.
   - For availability toggles, setting `is_online` is state-based. If `profile.is_online === online` or if a later event timestamp (`last_seen_at > occurred_at`) already took effect, the server responds with `{ ok: true, online, duplicate: true }`.
   - For chat messages, the primary key of the `messages` table is `id uuid`. Supplying `client_event_id` as the insert `id` causes postgres to reject duplicates via unique constraint `23505`. Catching this error and returning the existing message with `duplicate: true` guarantees exactly-once delivery across network drop-and-replay cycles.
   - For reviews, the database enforces `unique (booking_id, direction)`. On replaying a review for an already reviewed booking, postgres returns error code `23505`. Catching this and responding with HTTP 200 `{ ok: true, duplicate: true }` satisfies the outbox replayer contract and clears the queue item without throwing 409 Conflict.

2. **Outbox Vocabulary and Replayer Extensibility**:
   - Extending `OutboxEntry` to include `CashEntry`, `AvailabilityEntry`, `ChatEntry`, and `ReviewEntry` fits cleanly into the existing IndexedDB storage model (`idb-keyval`).
   - Each entry continues to be stored under its own isolated key (`outbox:entry:<id>`), with metadata tracked in `outbox:index`.
   - In `outbox-replayer.tsx`, `sendOutboxEntry` maps each kind to its dedicated route using `netFetch`, ensuring the 15-second write timeout (`WRITE_TIMEOUT_MS`) and exponential backoff are respected.
   - For `classifyReply`, recognizing HTTP 200 with `{ duplicate: true }` as `'duplicate'` and handling 409 `review_already_submitted` removes the resolved item from the queue immediately.

3. **Route Aliasing**:
   - Specifications cite both top-level and resource-nested paths (e.g., `POST /api/cash-confirm` and `POST /api/jobs/[id]/cash-confirm`; `POST /api/online` and `POST /api/provider/availability`; `POST /api/messages` and `POST /api/jobs/[id]/chat`; `POST /api/reviews` and `POST /api/jobs/[id]/review`).
   - Maintaining the top-level routes and adding nested proxy route handlers that delegate to the domain service provides 100% contract compatibility across client components and E2E test suites.

## Implementation Blueprint for the Worker

### Step 1: Extend `apps/provider/lib/outbox.ts`
1. Add new entry types and update `OutboxEntry`, `StoredEntry`, and `OutboxMeta`:
   ```ts
   export type StatusEntry = {
     id: string;
     kind: 'status';
     booking_id: string;
     status: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled';
     start_code?: string;
     cancellation_reason?: string;
     occurred_at: string;
     created_at: string;
   };

   export type CompleteEntry = {
     id: string;
     kind: 'complete';
     booking_id: string;
     notes: string;
     photo?: Blob;
     photo_name?: string;
     occurred_at: string;
     created_at: string;
   };

   export type CashEntry = {
     id: string; // idempotency_key / client_event_id
     kind: 'cash';
     booking_id: string;
     amount_pence?: number;
     occurred_at: string;
     created_at: string;
   };

   export type AvailabilityEntry = {
     id: string; // client_event_id
     kind: 'availability';
     booking_id?: string;
     online: boolean;
     occurred_at: string;
     created_at: string;
   };

   export type ChatEntry = {
     id: string; // client_event_id
     kind: 'chat';
     booking_id: string;
     content: string;
     occurred_at: string;
     created_at: string;
   };

   export type ReviewEntry = {
     id: string; // client_event_id
     kind: 'review';
     booking_id: string;
     rating: number;
     comment?: string | null;
     occurred_at: string;
     created_at: string;
   };

   export type OutboxEntry =
     | StatusEntry
     | CompleteEntry
     | CashEntry
     | AvailabilityEntry
     | ChatEntry
     | ReviewEntry;

   export type StoredEntry =
     | StatusEntry
     | Omit<CompleteEntry, 'photo'>
     | CashEntry
     | AvailabilityEntry
     | ChatEntry
     | ReviewEntry;

   export type OutboxMeta = {
     id: string;
     booking_id: string;
     kind: 'status' | 'complete' | 'cash' | 'availability' | 'chat' | 'review';
     status: string;
     created_at: string;
     occurred_at?: string;
     attempts: number;
     next_attempt_at: number | null;
     last_error: string | null;
   };
   ```

2. Update `metaFor` and `stripPhoto`:
   ```ts
   function metaFor(
     entry: OutboxEntry,
     attempts = 0,
     nextAttemptAt: number | null = null,
     lastError: string | null = null,
   ): OutboxMeta {
     let status: string;
     if (entry.kind === 'complete') {
       status = 'completed';
     } else if (entry.kind === 'status') {
       status = entry.status;
     } else if (entry.kind === 'availability') {
       status = entry.online ? 'online' : 'offline';
     } else {
       status = entry.kind;
     }
     return {
       id: entry.id,
       booking_id: entry.booking_id ?? 'global',
       kind: entry.kind,
       status,
       created_at: entry.created_at,
       occurred_at: entry.occurred_at,
       attempts,
       next_attempt_at: nextAttemptAt,
       last_error: lastError,
     };
   }

   function stripPhoto(entry: OutboxEntry): StoredEntry {
     if (entry.kind === 'complete') {
       const rest = { ...entry };
       delete rest.photo;
       return rest;
     }
     return { ...entry };
   }
   ```

3. Update `classifyReply` in `outbox.ts`:
   ```ts
   export function classifyReply(input: {
     status: number;
     ok: boolean;
     body?: unknown;
     retryAfterMs?: number;
     serverStatus?: string | null;
     targetStatus?: string;
   }): SendResult {
     const body = input.body as { duplicate?: unknown; error?: unknown; confirmed?: unknown } | undefined;
     if (input.ok) return body?.duplicate === true ? 'duplicate' : 'applied';

     const error = typeof body?.error === 'string' ? body.error : `http_${input.status}`;

     if (input.status === 401) return { kind: 'auth' };

     if (input.status === 408 || input.status === 429 || input.status >= 500) {
       return { kind: 'retry', error, retryAfterMs: input.retryAfterMs };
     }

     if (
       input.status === 409 &&
       (error === 'review_already_submitted' || body?.duplicate === true)
     ) {
       return 'duplicate';
     }

     if (
       input.status === 400 &&
       error === 'invalid_status_transition' &&
       input.serverStatus &&
       input.targetStatus &&
       isAtOrPastStatus(input.serverStatus, input.targetStatus)
     ) {
       return 'applied';
     }

     return { kind: 'needs_attention', error };
   }
   ```

### Step 2: Extend `apps/provider/components/outbox-replayer.tsx`
Update `sendOutboxEntry`:
```ts
export async function sendOutboxEntry(entry: OutboxEntry): Promise<SendResult> {
  let status: number;
  let ok: boolean;
  let body: unknown = {};
  let retryAfterHeader: string | null = null;

  if (entry.kind === 'status') {
    const netRes = await netFetch(`/api/jobs/${entry.booking_id}/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        status: entry.status,
        start_code: entry.start_code,
        cancellation_reason: entry.cancellation_reason ?? null,
        client_event_id: entry.id,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else if (entry.kind === 'complete') {
    const form = new FormData();
    form.set('notes', entry.notes);
    if (entry.photo) form.set('photo', entry.photo, entry.photo_name ?? 'completion.jpg');
    form.set('client_event_id', entry.id);
    form.set('occurred_at', entry.occurred_at);

    const sizeBytes = entry.photo ? entry.photo.size : 0;
    const timeoutMs = sizeBytes > 0 ? calculateUploadTimeoutMs(sizeBytes) : WRITE_TIMEOUT_MS;

    const netRes = await netFetch(`/api/jobs/${entry.booking_id}/complete`, {
      method: 'POST',
      body: form,
      sizeBytes,
      timeoutMs,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else if (entry.kind === 'cash') {
    const netRes = await netFetch('/api/cash-confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        booking_id: entry.booking_id,
        idempotency_key: entry.id,
        client_event_id: entry.id,
        amount_pence: entry.amount_pence,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else if (entry.kind === 'availability') {
    const netRes = await netFetch('/api/online', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        online: entry.online,
        client_event_id: entry.id,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else if (entry.kind === 'chat') {
    const netRes = await netFetch('/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        booking_id: entry.booking_id,
        content: entry.content,
        client_event_id: entry.id,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else if (entry.kind === 'review') {
    const netRes = await netFetch('/api/reviews', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        booking_id: entry.booking_id,
        rating: entry.rating,
        comment: entry.comment,
        client_event_id: entry.id,
        occurred_at: entry.occurred_at,
      }),
      timeoutMs: WRITE_TIMEOUT_MS,
      idempotent: true,
      maxRetries: 0,
    });
    if (netRes.kind === 'offline' || netRes.kind === 'timeout') {
      return { kind: 'retry', error: netRes.kind === 'timeout' ? 'timeout' : 'network' };
    }
    if (netRes.kind === 'auth') return { kind: 'auth' };
    status = netRes.status;
    ok = netRes.kind === 'ok';
    body = netRes.kind === 'ok' ? netRes.data : ('body' in netRes ? netRes.body ?? {} : {});
    if (netRes.kind === 'ok') retryAfterHeader = netRes.headers?.get('retry-after') ?? null;
  } else {
    return { kind: 'needs_attention', error: 'unknown_entry_kind' };
  }

  const retryAfterMs = parseRetryAfter(retryAfterHeader);
  const error =
    typeof (body as { error?: unknown })?.error === 'string'
      ? (body as { error: string }).error
      : `http_${status}`;

  let serverStatus: string | null | undefined;
  if (!ok && status === 400 && error === 'invalid_status_transition' && entry.kind === 'status') {
    serverStatus = await readBookingStatus(entry.booking_id);
    if (serverStatus === null) return { kind: 'retry', error: 'status_check_failed' };
  }

  return classifyReply({
    status,
    ok,
    body,
    retryAfterMs,
    serverStatus,
    targetStatus: targetStatusOf(entry),
  });
}
```

### Step 3: Hardening Domain Services and Server Routes

1. **Cash Confirmation**:
   - In `packages/domain/src/bookings/services/booking-service.ts`:
     Update `confirmCashPayment` to accept `idempotencyKey?: string | null`, `clientEventId?: string | null`, and `amountPence?: number | null`.
     If `payment.status === 'succeeded'`, return `{ duplicate: true, paymentId: payment.id }`.
     If `eventId` provided and caller is provider, optionally reserve event in `provider_job_events` (or update `payments`).
     Return `{ duplicate: boolean, paymentId: string }`.
   - In `apps/provider/app/api/cash-confirm/route.ts`:
     Update schema:
     ```ts
     const Schema = z.object({
       booking_id: z.string().uuid(),
       idempotency_key: z.string().uuid().optional(),
       client_event_id: z.string().uuid().optional(),
       amount_pence: z.number().int().optional(),
       occurred_at: z.string().optional(),
     });
     ```
     Return:
     `return NextResponse.json({ ok: true, confirmed: true, duplicate: result.duplicate });`
   - Create proxy route in `apps/provider/app/api/jobs/[id]/cash-confirm/route.ts`:
     Extract `params.id` as `booking_id` and execute the same confirmation logic.

2. **Availability Toggle**:
   - In `apps/provider/app/api/online/route.ts`:
     Update schema:
     ```ts
     const Schema = z.object({
       online: z.boolean(),
       client_event_id: z.string().uuid().optional(),
       idempotency_key: z.string().uuid().optional(),
       occurred_at: z.string().optional(),
     });
     ```
     Check profile state:
     ```ts
     const { data: profile } = await createServiceRole()
       .from('profiles')
       .select('is_online, last_seen_at')
       .eq('id', user.id)
       .single();
     if (profile && profile.is_online === online) {
       return NextResponse.json({ ok: true, online, duplicate: true });
     }
     if (profile?.last_seen_at && parsed.data.occurred_at) {
       if (new Date(profile.last_seen_at).getTime() > new Date(parsed.data.occurred_at).getTime()) {
         return NextResponse.json({ ok: true, online: profile.is_online, duplicate: true });
       }
     }
     await createServiceRole()
       .from('profiles')
       .update({ is_online: online, last_seen_at: parsed.data.occurred_at ?? new Date().toISOString() })
       .eq('id', user.id);
     return NextResponse.json({ ok: true, online, duplicate: false });
     ```
   - Create proxy route in `apps/provider/app/api/provider/availability/route.ts`:
     Delegate to the online toggle handler.

3. **Chat Messages**:
   - In `packages/domain/src/messages/services/message-service.ts`:
     Update `sendBookingMessage` input to accept `clientEventId?: string | null`.
     Check if message with `id = clientEventId` exists. If so, return `{ ...existing, duplicate: true }`.
     Insert with `...(input.clientEventId ? { id: input.clientEventId } : {})`.
     On conflict `23505`, query and return existing message with `{ duplicate: true }`.
     Only append to Firebase and send notification if `duplicate !== true`.
   - In `apps/provider/app/api/messages/route.ts`:
     Update schema to accept `client_event_id: z.string().uuid().optional()`.
     Return `{ ...message, duplicate: (message as any).duplicate === true, crisis }`.
   - Create proxy route in `apps/provider/app/api/jobs/[id]/chat/route.ts`:
     Extract `params.id` as `booking_id` and delegate to message handler.

4. **Reviews**:
   - In `packages/domain/src/reviews/services/review-service.ts`:
     Update `submitReview` to return `{ duplicate: boolean }`.
     On insert error with `error.code === '23505'`, return `{ duplicate: true }` instead of throwing an unhandled exception.
   - In `apps/provider/app/api/reviews/route.ts`:
     Update schema to accept `client_event_id: z.string().uuid().optional()`.
     On `review_already_submitted` or duplicate result, return `NextResponse.json({ ok: true, duplicate: true }, { status: 200 })`.
   - Create proxy route in `apps/provider/app/api/jobs/[id]/review/route.ts`:
     Extract `params.id` as `booking_id` and delegate to review handler.

### Step 4: Update Provider UI Call Sites

1. **`job-detail-client.tsx` Cash Confirmation**:
   Replace raw `fetch('/api/cash-confirm')` in `confirmCash`:
   - Generate `const eventId = newEventId(); const occurredAt = new Date().toISOString();`
   - Optimistically update local payment state:
     ```ts
     setPayment((cur: any) => ({
       ...cur,
       status: 'succeeded',
       cash_collected_at: occurredAt,
     }));
     ```
   - Attempt live dispatch via `netFetch('/api/cash-confirm', ...)`.
   - On `netRes.kind === 'offline' | 'timeout' | 'auth'` or network catch:
     Enqueue to outbox:
     ```ts
     await outbox.enqueue({
       id: eventId,
       kind: 'cash',
       booking_id: id,
       amount_pence: booking?.total_pence,
       occurred_at: occurredAt,
       created_at: occurredAt,
     });
     toast('Offline: cash collection recorded and will sync on reconnect', 'info');
     ```

2. **`job-detail-client.tsx` Chat Messaging**:
   Replace raw `fetch('/api/messages')` in `sendChatMessage`:
   - Generate `const eventId = newEventId(); const occurredAt = new Date().toISOString();`
   - Optimistically render draft message in chat stream with temporary pending status.
   - Dispatch via `netFetch('/api/messages', ...)`.
   - On offline/timeout/network catch:
     Enqueue to outbox:
     ```ts
     await outbox.enqueue({
       id: eventId,
       kind: 'chat',
       booking_id: id,
       content: body,
       occurred_at: occurredAt,
       created_at: occurredAt,
     });
     ```

3. **`job-detail-client.tsx` Review Submission**:
   Replace raw `fetch('/api/reviews')` in `submitCustomerReview`:
   - Generate `const eventId = newEventId(); const occurredAt = new Date().toISOString();`
   - Optimistically mark `setReviewed(true)`.
   - Dispatch via `netFetch('/api/reviews', ...)`.
   - On offline/timeout/network catch:
     Enqueue to outbox:
     ```ts
     await outbox.enqueue({
       id: eventId,
       kind: 'review',
       booking_id: id,
       rating,
       comment: reviewComment || null,
       occurred_at: occurredAt,
       created_at: occurredAt,
     });
     toast('Review saved offline and will sync on reconnect', 'info');
     ```

4. **`dashboard.tsx` Availability Toggle**:
   Replace raw `fetch('/api/online')` in `toggleOnline`:
   - Generate `const eventId = newEventId(); const occurredAt = new Date().toISOString();`
   - Optimistically set `setOnline(next)`.
   - Dispatch via `netFetch('/api/online', ...)`.
   - On offline/timeout/network catch:
     Enqueue to outbox:
     ```ts
     await outbox.enqueue({
       id: eventId,
       kind: 'availability',
       booking_id: 'global',
       online: next,
       occurred_at: occurredAt,
       created_at: occurredAt,
     });
     toast('Status change queued and will sync on reconnect', 'info');
     ```

## Caveats

- **Firebase Realtime Offline Chat Limitation**: Offline chat messages are queued locally and synchronized with PostgreSQL upon reconnection. In-app Firebase chat listeners will only receive the message once the outbox replayer flushes to the server, as Firebase Admin writes originate server-side.
- **Provider Location Telemetry on Cash and Availability**: When going online, `postCurrentLocation()` is called. If the provider is offline, the location request will be handled by the location fallback chain investigated in Feature F09 / M6.
- **No Database Migrations Required**: All underlying tables (`payments`, `profiles`, `messages`, `reviews`, `provider_job_events`) already have the necessary columns and unique constraints. No SQL migration is required.

## Conclusion

The architecture for Milestone 3 Features 13 & 14 is fully specified and validated against the codebase. By extending `OutboxEntry` with four dedicated action types (`cash`, `availability`, `chat`, `review`) and implementing server deduplication through existing unique keys and status checks, the system ensures that lost responses resolve as acknowledged duplicates with zero data loss across flaky network transitions.

## Verification Method

1. **Unit Tests**:
   - Run provider outbox test suite:
     `pnpm --filter @urban-assist/provider test apps/provider/lib/outbox.test.ts`
   - Run typecheck on provider app:
     `pnpm --filter @urban-assist/provider typecheck`
   - Run cash confirmation route test:
     `pnpm --filter @urban-assist/provider test apps/provider/app/api/cash-confirm/route.test.ts`
   - Run online toggle route test:
     `pnpm --filter @urban-assist/provider test apps/provider/app/api/online/route.test.ts`

2. **E2E Test Suite and Chaos Simulation**:
   - Run all E2E APK test tiers:
     `pnpm exec vitest run --config tests/e2e-provider-apk/vitest.config.mts`
   - Run the 50-run network flapping chaos simulation:
     `node tests/e2e-provider-apk/flaky-network-simulation.test.mjs`
     Verify output shows: `>>> ACCEPTANCE CRITERIA VERIFIED: 0 LOST EVENTS ACROSS 50 RUNS (Exit Code: 0) <<<`.
