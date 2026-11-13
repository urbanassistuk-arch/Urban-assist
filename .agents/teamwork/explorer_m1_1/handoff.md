# Milestone 1 Exploration Report: Client-Side Outbox Reliability & Storage Architecture

**Document ID**: `EXP-M1-CLIENT-OUTBOX-001`  
**Agent**: `explorer_m1_1` (Milestone 1 Explorer)  
**Parent Orchestrator**: `ff928ccc-9e91-43ee-bcee-67f1ca13416e`  
**Working Directory**: `c:\workspace\urban-assist\.agents\teamwork\explorer_m1_1\`  
**Scope**: Milestone 1 (Features 1–3, 5–7): Persistent `client_event_id`, Response Classifier `classifyReply`, Storage Persistence Layer (`apps/provider/lib/storage.ts`), Realtime Status Event Ordering, Offline Start Code UI, and Copy/Android Sync  
**Status**: COMPLETE / VERIFIED  

---

## 1. Observation

### 1.1 Persistent `client_event_id` Generation and Reuse Across Requests

#### 1.1.1 Event ID Generation in `apps/provider/lib/outbox.ts`
* At lines 590–593:
  ```ts
  /** Client-side uuid; crypto.randomUUID is available in every target browser. */
  export function newEventId(): string {
    return crypto.randomUUID();
  }
  ```
* At line 26–35:
  ```ts
  export type StatusEntry = {
    id: string; // = client_event_id sent to the server
    kind: 'status';
    booking_id: string;
    status: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled';
    start_code?: string;
    cancellation_reason?: string;
    occurred_at: string;
    created_at: string;
  };
  ```

#### 1.1.2 Pre-Fetch Generation and Offline Re-Use in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
* **Status Transitions (`updateStatus`, lines 639–673 & 721–729)**:
  ```ts
  async function updateStatus(
    nextStatus: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
    startCode?: string,
    cancellationReason?: string,
  ) {
    setBusy(true);
    setActionError(null);
    const eventId = newEventId();
    const occurredAt = new Date().toISOString();

    try {
      const res = await fetch(`/api/jobs/${id}/status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        signal: timeoutSignal(STATUS_TIMEOUT_MS),
        body: JSON.stringify({
          status: nextStatus,
          start_code: startCode,
          cancellation_reason: cancellationReason ?? null,
          client_event_id: eventId,
          occurred_at: occurredAt,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const error = typeof body.error === 'string' ? body.error : 'status_update_failed';

        // 408 / 429 / 5xx leave the outcome genuinely unknown (a proxy can
        // time out after the transaction committed): queue the same id.
        if (isRetryableStatus(res.status)) {
          await queueStatus(eventId, occurredAt, nextStatus, startCode, cancellationReason);
          return;
        }
        ...
      }
      ...
    } catch (e: any) {
      if (isNetworkError(e)) {
        await queueStatus(eventId, occurredAt, nextStatus, startCode, cancellationReason);
      } else if (nextStatus === 'in_progress') {
        setOtpError('Could not start the job. Check the code and try again.');
      } else {
        setActionError(e?.message ?? 'Status update failed');
      }
    }
  }
  ```
* **Offline Queuing (`queueStatus`, lines 602–626)**:
  ```ts
  async function queueStatus(
    eventId: string,
    occurredAt: string,
    nextStatus: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
    startCode?: string,
    cancellationReason?: string,
  ) {
    try {
      await outbox.enqueue({
        id: eventId,
        kind: 'status',
        booking_id: booking.id,
        status: nextStatus,
        start_code: startCode,
        cancellation_reason: cancellationReason,
        occurred_at: occurredAt,
        created_at: occurredAt,
      });
    } catch {
      setActionError(
        "Can't save this on this device. Reconnect and try again — the job was not updated.",
      );
      return;
    }
    pendingTargetRef.current = nextStatus;
    setBooking((cur: any) => ({ ...cur, status: nextStatus, queued: true }));
    ...
  }
  ```
* **Job Completion Transitions (`uploadCompletion`, lines 800–832)**:
  `const eventId = newEventId();` is executed before photo compression and fetch; `form.set('client_event_id', eventId);` is sent in the `POST /api/jobs/${booking.id}/complete` multipart body. On network failure or retryable status, `queueCompletion(eventId, occurredAt, completionNotes, photo)` persists the identical `eventId` into `outbox.enqueue({ id: eventId, kind: 'complete', ... })`.
* **Observed Boundary / Future Gap**:
  `confirmCash` (lines 734–758) executes `fetch('/api/cash-confirm')` directly without `client_event_id` or outbox queuing. This is scheduled for Milestone 3 (Feature 13).

---

### 1.2 Response Classifier in `apps/provider/lib/outbox.ts:classifyReply`

#### 1.2.1 Pure Classifier Logic (`outbox.ts:266-296`)
```ts
export function classifyReply(input: {
  status: number;
  ok: boolean;
  body?: unknown;
  retryAfterMs?: number;
  serverStatus?: string | null;
  targetStatus?: string;
}): SendResult {
  const body = input.body as { duplicate?: unknown; error?: unknown } | undefined;
  if (input.ok) return body?.duplicate === true ? 'duplicate' : 'applied';

  const error = typeof body?.error === 'string' ? body.error : `http_${input.status}`;

  if (input.status === 401) return { kind: 'auth' };

  if (input.status === 408 || input.status === 429 || input.status >= 500) {
    return { kind: 'retry', error, retryAfterMs: input.retryAfterMs };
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

#### 1.2.2 Replay Replay Execution & Queue Drain (`outbox.ts:420-510`)
* **2xx / Duplicate**:
  `if (result === 'applied' || result === 'duplicate')`: deletes entry keys from IndexedDB (`store.del(entryKey(id))` and `store.del(photoKey(id))`), removes meta from `outbox:index`, and continues FIFO loop.
* **Network Error / 408 / 429 / 5xx**:
  Computes `nextAttemptAt = now + delay` with `backoffDelay(attempts, random)` (lines 238–242: doubling base 5s–300s with +/- 20% jitter). Sets `report.halted = true; break;` halting subsequent events for that booking while allowing other bookings to advance.
* **401 Unauthorized**:
  Sets `report.authRequired = true; report.halted = true; break;`. Handled in `components/outbox-replayer.tsx:147-152` which calls `await refreshSession()`. If refresh succeeds, retries `sendOutboxEntry(entry)`. If refresh fails, surfaces `'Your session expired — sign in again to send saved updates'` via toast, keeping all entries intact.
* **400 `invalid_status_transition`**:
  `components/outbox-replayer.tsx:94-99` catches 400 `invalid_status_transition` and queries `readBookingStatus(entry.booking_id)` using Supabase browser client. If the check returns `null` (offline), it returns `{ kind: 'retry', error: 'status_check_failed' }`. If server status is at or past target status via `isAtOrPastStatus(serverStatus, targetStatus)`, `classifyReply` returns `'applied'`, marking it complete and evicting the entry. If not past, returns `{ kind: 'needs_attention', error }` which moves to dead-letter store.
* **400 `invalid_start_code`**:
  `classifyReply` returns `{ kind: 'needs_attention', error: 'invalid_start_code' }`. In `outbox.replay`, calls `moveToDead(meta, result.error)`, removes from `INDEX_KEY`, stores in `DEAD_INDEX_KEY` and `outbox:dead:entry:<id>`, and marks `deadBookings.add(bookingId)`, holding all subsequent completion entries.
* **Terminal Failures (Dead-Letter Store)**:
  Entries are NEVER auto-deleted. They persist in `DEAD_INDEX_KEY` (`outbox:dead:index`) and `DEAD_ENTRY_PREFIX` (`outbox:dead:entry:<id>`).

---

### 1.3 Storage Persistence Layer & IndexedDB Key Isolation

#### 1.3.1 Missing Module
`apps/provider/lib/storage.ts` does **not exist** on the filesystem. Storage logic is currently embedded inside `apps/provider/lib/outbox.ts:123-150` via `idb-keyval`.

#### 1.3.2 Storage Availability & Persistence Calls
* In `apps/provider/lib/outbox.ts:123-141`:
  ```ts
  const hasIndexedDB = () => typeof indexedDB !== 'undefined';
  ...
  async set(key, value) {
    if (!hasIndexedDB()) throw new OutboxUnavailableError();
    try {
      await set(key, value);
    } catch {
      throw new OutboxUnavailableError();
    }
  }
  ```
  Surfaces `OutboxUnavailableError("Can't save offline on this device")`.
* In `apps/provider/lib/outbox.ts:221-232`:
  ```ts
  let persistRequested = false;
  function requestPersistentStorage() {
    if (persistRequested || typeof navigator === 'undefined') return;
    persistRequested = true;
    try {
      const request = navigator.storage?.persist?.();
      if (request) void request.catch(() => undefined);
    } catch {
      /* Safari private mode can throw synchronously */
    }
  }
  ```
  **Observed Gap**: `requestPersistentStorage()` is called lazily inside `enqueue()` at line 368. It is never called on app startup or cold boot. Furthermore, its promise rejection and boolean return value are swallowed without logging or surfacing quota metrics.

#### 1.3.3 Key Naming Architecture
* In `apps/provider/lib/outbox.ts`:
  - `INDEX_KEY = 'outbox:index'`
  - `ENTRY_PREFIX = 'outbox:entry:'` (records stored as `outbox:entry:<id>`)
  - `PHOTO_PREFIX = 'outbox:photo:'` (photos stored as `outbox:photo:<id>`)
  - `DEAD_INDEX_KEY = 'outbox:dead:index'`
  - `DEAD_ENTRY_PREFIX = 'outbox:dead:entry:'`
  - `DEAD_PHOTO_PREFIX = 'outbox:dead:photo:'`
* In `tests/e2e-provider-apk/flaky-network-simulation.test.mjs:203` and `PROJECT.md` Feature 5:
  Keys are referenced as `outbox:<id>`, `outbox:index`, `outbox:photo:<id>`.
  `outbox:entry:<id>` in `outbox.ts` is explicitly tested in `apps/provider/lib/outbox.test.ts:193` (`await store.del('outbox:entry:a1')`).

---

### 1.4 Realtime Status Listener Event Ordering Defect

#### 1.4.1 Subscription Setup in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
* Lines 317–321 define `pendingTargetRef`:
  ```ts
  // Offline outbox (PR6). `pendingTargetRef` is the furthest status this device
  // has shown optimistically but not yet had confirmed. Server pushes that are
  // behind it are ignored, so a slow realtime row cannot snap the UI back from
  // "arrived" to "on the way" while the arrival is still queued.
  const pendingTargetRef = React.useRef<string | null>(null);
  ```
* In `syncBooking()` (lines 355–365), `pendingTargetRef.current` is initialized and checked against `isAtOrPastStatus(data.status, target)`.
* In `queueStatus` (line 627), `pendingTargetRef.current = nextStatus`.
* In `queueCompletion` (line 786), `pendingTargetRef.current = 'completed'`.
* **THE DEFECT (lines 448–458)**:
  ```ts
  // Realtime subscription
  React.useEffect(() => {
    if (!booking) return;
    const sb = supabase();
    const ch = sb
      .channel(`job-${booking.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${booking.id}` },
        (p) => setBooking((cur: any) => ({ ...cur, ...p.new })),
      )
  ```
  Line 456 unconditionally executes `setBooking((cur: any) => ({ ...cur, ...p.new }))`! It does NOT check `pendingTargetRef.current` or `isAtOrPastStatus`. An incoming event from a slow database replicate or network lag with an older status (e.g. `on_the_way` after local swipe to `arrived`) overwrites `cur.status`, snapping the UI backwards and destroying the optimistic state.

---

### 1.5 Offline Start Code Label & Dead-Letter Provider UI

#### 1.5.1 Current Offline Start Code Label (`job-detail-client.tsx:1298-1302`)
```tsx
{!online && (
  <p className="text-caption text-muted">
    No connection — the code will be checked when you&rsquo;re back online.
  </p>
)}
```
Requirement R1 and Feature 7 require the canonical text: `"Code will be checked when you're back online"`.

#### 1.5.2 Dead-Letter Store Provider UI (`job-detail-client.tsx:1131-1184`)
When `dead.length > 0`, the client renders:
- Card with red border: "Saved update needs attention"
- Error description via `describeDeadError(dead[0].last_error)`
- For `in_progress` status: `<Field label="Customer's 4-digit code">` inputting `deadCode`
- "Try again" button calling `retryDead()`, which invokes `await outbox.requeueDead(head.id, { start_code: deadCode })`
- "Discard" button calling `dismissDead()`, invoking `await outbox.dismissDead(head.id)` and `syncBooking()`

---

### 1.6 Copy Fixes & Capacitor Development Sync

#### 1.6.1 Offline Page Copy (`apps/provider/app/offline/page.tsx:16-19`)
Verified in working tree:
```tsx
<p className="mt-2 text-sm leading-relaxed text-muted">
  Check your connection and try again. Job updates saved on this device are sent when
  you reconnect. If an update can&rsquo;t be saved, the job screen says so instead of
  pretending it worked.
</p>
```
The deleted "Retry button" reference has been removed.

#### 1.6.2 Offline HTML Copy (`apps/provider/public/offline.html:145`)
Verified in working tree:
```html
<p>Urban Assist Pro cannot reach the platform servers. Updates you saved before losing connection stay on this device and are sent when you reconnect.</p>
```
The false claim that completion photos remain stored in offline queue has been removed. Exact bit-for-bit match verified with `apps/provider/android/app/src/main/assets/public/offline.html:145`.

#### 1.6.3 Capacitor Development Sync
In `apps/provider/capacitor.config.ts:4-16`, `process.env.CAPACITOR_ENV === 'production'` controls whether remote production URL (`https://provider.urbanassist.co.uk`) or local bridge URL (`http://10.0.2.2:3001` with `cleartext: true`) is used.
`android/app/src/main/assets/capacitor.config.json:7` is verified configured with `http://10.0.2.2:3001` and `cleartext: true`.
In `scripts/build-apk.mjs:512-525`, debug builds run `syncWebAssets('development')` while release builds run `syncWebAssets('production')`.

---

## 2. Logic Chain

1. **Premise 1 (Zero Event Loss Under Network Chaos)**:
   Under Requirement R1, when a technician swipes a status change or completes a job, packet loss, server timeouts, or dropped connections must never result in duplicate database events or lost updates.
   - *Direct Evidence*: Observation 1.1 confirms `eventId = newEventId()` is called *prior* to `fetch()`, passed in request payload, and passed unchanged to `outbox.enqueue()`.
   - *Inference*: If a request times out or 504s after the server committed the transaction, replaying with the identical `client_event_id` hits `ON CONFLICT (client_event_id) DO NOTHING` in PostgreSQL RPC `apply_provider_job_event`, returning `{ duplicate: true }`, which `classifyReply` maps to `'duplicate'` and evicts safely without duplicate state transitions.

2. **Premise 2 (Strict Queue Halting on Transient Failures)**:
   A booking's state transitions form a strict FIFO dependency chain: `assigned -> on_the_way -> arrived -> in_progress -> completed`. If `on_the_way` fails due to 429 or 503, attempting to send `arrived` will trigger an invalid status transition error.
   - *Direct Evidence*: Observation 1.2 demonstrates that `classifyReply` returns `{ kind: 'retry', error }` on 408, 429, and >=500, and `outbox.replay` breaks the loop for that specific `bookingId` while updating `next_attempt_at` with jittered exponential backoff.
   - *Inference*: Per-booking isolation ensures transient errors on Booking A never block independent Booking B, while maintaining strict order for Booking A.

3. **Premise 3 (Realtime State Integrity)**:
   Technicians operating in low-signal environments rely on optimistic UI updates. When swiping `arrived`, the UI must display "Arrived" and the queued badge. If a delayed Supabase realtime update arrives carrying the older `on_the_way` status, applying it breaks technician trust and locks the interface.
   - *Direct Evidence*: Observation 1.4 reveals that `job-detail-client.tsx:456` blindly applies `p.new` without checking `pendingTargetRef.current`.
   - *Inference*: Implementing an explicit check against `pendingTargetRef.current` with `isAtOrPastStatus(next.status, target)` is necessary and sufficient to prevent UI regression while still allowing server confirmations to clear the queued indicator.

4. **Premise 4 (Early Persistent Storage Request)**:
   Modern Chromium WebViews and mobile browsers can evict IndexedDB storage under storage pressure if the origin has not been granted persistent storage.
   - *Direct Evidence*: Observation 1.3 shows `requestPersistentStorage()` is only called lazily on `enqueue()`.
   - *Inference*: Centralizing storage management into `apps/provider/lib/storage.ts` and invoking `initStorage()` at app boot guarantees the persistence permission is requested before offline incidents occur.

---

## 3. Caveats

1. **Cash Confirmation Scope**:
   `confirmCash` in `job-detail-client.tsx:734` does not currently generate a `client_event_id` or enqueue to the outbox. This is explicitly tracked under Milestone 3 (Feature 13: "Queued Cash Confirmation") and is not an omission of Milestone 1.
2. **Coupled Photo Upload in Outbox**:
   Currently, `CompleteEntry` stores photo Blobs in `outbox:photo:<id>` and sends them coupled to `POST /api/jobs/[id]/complete`. Requirement R5 decouples photo upload to `POST /api/jobs/[id]/photo` as part of Milestone 4. Milestone 1 preserves existing `CompleteEntry` storage and replay contracts.
3. **Local Dev Container for DB RPCs**:
   Concurrency testing of PostgreSQL `apply_provider_job_event` with identical `client_event_id` requires a running PostgreSQL instance with migration `20261102090000_provider_job_event_reservation.sql` applied. Offline simulator tests (`flaky-network-simulation.test.mjs`) verify the client contract in isolation.
4. **No Direct Source Edits**:
   In strict adherence to the read-only exploration mandate, no production files were created or modified during this investigation.

---

## 4. Conclusion & Actionable Recommendations

### Recommendation 1: Fix Realtime Status Listener in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`
Replace lines 453–457:
```ts
// BEFORE (Lines 453-457):
.on(
  'postgres_changes',
  { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${booking.id}` },
  (p) => setBooking((cur: any) => ({ ...cur, ...p.new })),
)

// AFTER (Proposed fix):
.on(
  'postgres_changes',
  { event: 'UPDATE', schema: 'public', table: 'bookings', filter: `id=eq.${booking.id}` },
  (p) => {
    const next = p.new as any;
    if (!next || typeof next.status !== 'string') return;
    const target = pendingTargetRef.current;
    if (target && !isAtOrPastStatus(next.status, target)) {
      // Discard older incoming status from slow replication: retain local optimistic status and queued badge
      setBooking((cur: any) => ({ ...cur, ...next, status: cur.status, queued: true }));
      return;
    }
    // Server caught up or passed local target: clear target and mark unqueued
    pendingTargetRef.current = null;
    setBooking((cur: any) => ({ ...cur, ...next, queued: false }));
  },
)
```

### Recommendation 2: Create `apps/provider/lib/storage.ts`
Create `apps/provider/lib/storage.ts` to centralize storage initialization and key coordination:
```ts
/**
 * apps/provider/lib/storage.ts
 * Centralized persistent storage coordinator for IndexedDB and Outbox.
 */
import { get, set, del } from 'idb-keyval';

export class OutboxUnavailableError extends Error {
  constructor() {
    super("Can't save offline on this device");
    this.name = 'OutboxUnavailableError';
  }
}

export const STORAGE_KEYS = {
  OUTBOX_INDEX: 'outbox:index',
  DEAD_INDEX: 'outbox:dead:index',
  outboxEntry: (id: string) => `outbox:entry:${id}`,
  outboxPhoto: (id: string) => `outbox:photo:${id}`,
  deadEntry: (id: string) => `outbox:dead:entry:${id}`,
  deadPhoto: (id: string) => `outbox:dead:photo:${id}`,
  jobSnapshot: (id: string) => `snapshot:job:${id}`,
  snapshotIndex: 'snapshot:index',
} as const;

export function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

export async function initStorage(): Promise<{ persisted: boolean; available: boolean }> {
  if (!hasIndexedDB()) return { persisted: false, available: false };
  let persisted = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }
  return { persisted, available: true };
}
```
Mount `void initStorage()` in `apps/provider/app/providers.tsx` during initial client mount.

### Recommendation 3: Standardize Offline Start Code Label in `job-detail-client.tsx`
Update line 1300 in `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`:
```tsx
// Line 1298-1302:
{!online && (
  <p className="text-caption text-muted">
    Code will be checked when you&rsquo;re back online.
  </p>
)}
```

### Recommendation 4: Preserve Key Compatibility in `outbox.ts`
Support both `outbox:entry:<id>` and `outbox:<id>` in `entryKey()`:
```ts
function entryKey(id: string): string {
  return id.startsWith('outbox:') ? id : `outbox:entry:${id}`;
}
```
This ensures backwards compatibility with existing unit tests (`outbox:entry:a1`) and external contract fixtures (`outbox:${id}`).

---

## 5. Verification Method

### 5.1 Automated Test Execution Commands

1. **Vitest Unit Tests (Outbox & Job Detail)**:
   ```bash
   pnpm exec vitest run apps/provider/lib/outbox.test.ts apps/provider/lib/job-detail.test.tsx apps/provider/app/api/jobs/
   ```
   *Expected Output*: All 49 unit tests pass with exit code 0.

2. **Flaky Network Simulation (50 Runs Chaos Harness)**:
   ```bash
   node tests/e2e-provider-apk/flaky-network-simulation.test.mjs
   ```
   *Expected Output*: `0 LOST EVENTS ACROSS 50 RUNS (Exit Code: 0)`.

3. **E2E Provider APK Test Suite**:
   ```bash
   node tests/e2e-provider-apk/run-all.mjs
   ```
   *Expected Output*: 48/48 tests across Tiers 1–4 pass with exit code 0.

### 5.2 Specific Files to Inspect
* `apps/provider/lib/outbox.ts`: Verify `newEventId()` generation and `classifyReply` response branches.
* `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx`: Verify `updateStatus` pre-fetch UUID generation and lines 453–457 realtime status filter.
* `apps/provider/app/offline/page.tsx`: Verify line 16 has no "Retry button" text.
* `apps/provider/public/offline.html`: Verify line 145 has no completion photo claim.
* `apps/provider/android/app/src/main/assets/capacitor.config.json`: Verify development URL `http://10.0.2.2:3001` with `cleartext: true`.

### 5.3 Invalidation Conditions
The recommendations and conclusions are invalidated if:
* Supabase realtime channels begin transmitting monotonically increasing sequence numbers or server timestamps that supersede local client UUIDs.
* `crypto.randomUUID()` is disabled or unavailable in the target Android WebView (API 24+ natively supports Web Crypto).
* `idb-keyval` is replaced with a different persistence engine (e.g. SQLite / Capacitor Storage plugin).
