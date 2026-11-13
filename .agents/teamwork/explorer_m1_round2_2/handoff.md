# Investigation Report: Outbox Dead-Letter Requeue FIFO Ordering Defect

## 1. Observation

### 1.1 Codebase Structure and Current Implementation
In `apps/provider/lib/outbox.ts`, lines 529-570 implement `requeueDead`:
```ts
    /**
     * Move a dead letter back into the live queue, optionally patching the
     * start code the provider re-entered. The booking chain unblocks and the
     * replayer is asked to try immediately.
     */
    async requeueDead(id: string, patch: { start_code?: string } = {}): Promise<boolean> {
      let moved = false;
      await locked(async () => {
        const dead = await readDeadIndex();
        const meta = dead.find((item) => item.id === id);
        if (!meta) return;
        const entry = await loadDeadEntry(meta);
        if (!entry) return;

        const nextEntry: OutboxEntry =
          entry.kind === 'status' && patch.start_code != null
            ? { ...entry, start_code: patch.start_code }
            : entry;

        await store.set(entryKey(id), stripPhoto(nextEntry));
        if (nextEntry.kind === 'complete' && nextEntry.photo) {
          await store.set(photoKey(id), nextEntry.photo);
        }

        const index = await readIndex();
        if (!index.some((item) => item.id === id)) {
          index.push({
            ...meta,
            attempts: 0,
            next_attempt_at: null,
            last_error: null,
          });
          await store.set(INDEX_KEY, index);
        }

        await store.del(deadEntryKey(id));
        await store.del(deadPhotoKey(id));
        await store.set(
          DEAD_INDEX_KEY,
          dead.filter((item) => item.id !== id),
        );
        moved = true;
      });
      emit(OUTBOX_CHANGED);
      if (moved) emit(OUTBOX_RETRY, { entry_id: id });
      return moved;
    },
```
Notice specifically lines 548-557:
```ts
        const index = await readIndex();
        if (!index.some((item) => item.id === id)) {
          index.push({
            ...meta,
            attempts: 0,
            next_attempt_at: null,
            last_error: null,
          });
          await store.set(INDEX_KEY, index);
        }
```

### 1.2 Replay Execution Mechanism
In `apps/provider/lib/outbox.ts`, lines 420-435:
```ts
      await locked(async () => {
        let index = await readIndex();
        if (index.length === 0) return;

        // A dead letter blocks every later entry for that booking: they were
        // chained on the transition that failed. Visible in the job screen
        // until the provider re-enters the code or discards the entry.
        const deadBookings = new Set((await readDeadIndex()).map((meta) => meta.booking_id));
        const bookingIds = [...new Set(index.map((meta) => meta.booking_id))];

        for (const bookingId of bookingIds) {
          if (report.authRequired) break;
          if (deadBookings.has(bookingId)) continue;

          const own = index.filter((meta) => meta.booking_id === bookingId);
          for (const meta of own) {
```
And lines 496-505 when an entry receives `needs_attention` (such as `invalid_start_code`):
```ts
            // needs_attention: keep the entry, hold the chain, show it to the
            // provider. Nothing is deleted by a replay.
            index = index.filter((item) => item.id !== meta.id);
            await store.set(INDEX_KEY, index);
            await moveToDead(meta, result.error);
            deadBookings.add(bookingId);
            report.needsAttention.push({
              booking_id: bookingId,
              entry_id: meta.id,
              error: result.error,
            });
            break;
```

### 1.3 Adversarial Reproduction in `tests/e2e-provider-apk/adversarial-milestone1.test.ts`
In `tests/e2e-provider-apk/adversarial-milestone1.test.ts`, lines 190-259 define test `1.4`:
```ts
  it('1.4 - Booking-scoped quarantine: invalid start code blocks only that booking, allows peer bookings, and unblocks on requeue', async () => {
    const store = memoryStore([
      makeStatus('a1', 'BookingA', 'in_progress', '0000'), // bad code
      makeComplete('a2', 'BookingA'),                      // chained completion
      makeStatus('b1', 'BookingB', 'on_the_way'),          // independent peer
      makeStatus('b2', 'BookingB', 'arrived'),
    ]);
    const box = createOutbox(store);

    const sendMock = vi.fn(async (entry: OutboxEntry): Promise<SendResult> => {
      if (entry.id === 'a1') {
        return { kind: 'needs_attention', error: 'invalid_start_code' };
      }
      return 'applied';
    });

    const report = await box.replay(sendMock);
...
    // Provider corrects start code and requeues
    const requeued = await box.requeueDead('a1', { start_code: '5821' });
    expect(requeued).toBe(true);

    expect(await box.listDead('BookingA')).toHaveLength(0);
    expect(await box.list()).toHaveLength(2);

    // Replay now successfully processes both a1 (with corrected code) and a2
    const seenReplay: OutboxEntry[] = [];
    const report3 = await box.replay(async (e) => {
      seenReplay.push(e);
      return 'applied';
    });

    expect(report3.applied).toEqual(['BookingA']);
    expect(seenReplay).toHaveLength(2);
    // EMPIRICAL DEFECT CONFIRMED:
    // Expected FIFO order per booking: a1 (in_progress) THEN a2 (completed).
    // Actual implementation behavior: requeueDead executes index.push(), which appends a1 to the
    // END of the queue. Consequently, a2 (completed) is attempted BEFORE a1 (in_progress)!
    // In production, sending completed before in_progress fails transition check with 400 invalid_status_transition.
    expect(seenReplay[0].id).toBe('a2');
    expect(seenReplay[1].id).toBe('a1');

    // Live and dead queues are now 100% clean
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(0);
  });
```

### 1.4 Existing Unit Test in `apps/provider/lib/outbox.test.ts`
In `apps/provider/lib/outbox.test.ts`, lines 143-160:
```ts
  it('requeues a dead letter with a corrected start code and unblocks the chain', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'in_progress')]));
    await box.replay(async () => ({
      kind: 'needs_attention',
      error: 'invalid_start_code',
    }));

    await expect(box.requeueDead('a1', { start_code: '4321' })).resolves.toBe(true);
    expect(await box.listDead('A')).toEqual([]);

    const seen: OutboxEntry[] = [];
    await box.replay(async (entry) => {
      seen.push(entry);
      return 'applied';
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: 'a1', start_code: '4321' });
  });
```
This test only seeded a single entry `a1`, so it never asserted relative ordering between a requeued dead letter and pending successor entries.

---

## 2. Logic Chain

1. **FIFO Invariant Contract**:
   `apps/provider/lib/outbox.ts:11-12` states:
   `"The index is ordered: FIFO per booking is a correctness property, not a preference."`
   Booking transitions are strictly sequential state machines: `on_the_way -> arrived -> in_progress -> completed`. Attempting `completed` before `in_progress` triggers an immediate `400 invalid_status_transition` error from the server.

2. **Quarantine State Transitions**:
   When `a1` (`in_progress`) fails with `invalid_start_code`:
   - `a1` is removed from `outbox:index` and written to `outbox:dead:entry:a1` and `outbox:dead:index` (`apps/provider/lib/outbox.ts:496-505`).
   - `a2` (`completed`) remains in `outbox:index`.
   - `deadBookings.add('BookingA')` halts further replay for `BookingA`.
   - At this point, `outbox:index` holds `[a2]`.

3. **Defect in `requeueDead`**:
   When the provider enters the corrected start code in the UI (`job-detail-client.tsx:896`), `requeueDead('a1', { start_code: '5821' })` is executed.
   At line 550, `requeueDead` executes:
   `index.push({ ...meta, attempts: 0, next_attempt_at: null, last_error: null })`.
   Because `index` already had `[a2]`, appending `a1` results in `[a2, a1]`.

4. **Inverted Replay Order**:
   When `replay()` runs next:
   - `deadBookings` no longer contains `'BookingA'`.
   - `own = index.filter(meta => meta.booking_id === 'BookingA')` yields `[a2, a1]`.
   - The replayer loops through `own` and sends `a2` (`completed`) first.
   - The server rejects `a2` with `400 invalid_status_transition` because the booking is still at `arrived` on the server (`a1` has not been applied yet).

5. **Optimal Insertion Positioning**:
   - In `outbox:index`, all entries for the same booking were originally ordered chronologically.
   - When an entry `a1` for `BookingA` was dead-lettered, any earlier entries had already succeeded and been removed from `index`.
   - Therefore, any entries for `BookingA` currently remaining in `outbox:index` are guaranteed to be successors of `a1`.
   - Finding the first index of `BookingA` in `outbox:index`:
     `const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);`
   - If `firstIndex !== -1`:
     `index.splice(firstIndex, 0, requeuedMeta);`
     This restores `requeuedMeta` (`a1`) to the head of `BookingA`'s queue, immediately before its first pending successor (`a2`).
   - If `firstIndex === -1` (no pending entries exist for `BookingA`):
     `index.push(requeuedMeta);`
     This places `requeuedMeta` into the queue without disturbing peer bookings.

6. **Why `firstIndex` Splice is Superior to Timestamp Sorting**:
   - In automated unit tests (`adversarial-milestone1.test.ts` and `outbox.test.ts`), all test fixtures use a static timestamp string (`ISO_NOW = '2026-11-02T10:00:00.000Z'` or `AT = '2026-09-09T10:00:00.000Z'`). If the implementation relied solely on `item.created_at > meta.created_at`, the comparison `ISO_NOW > ISO_NOW` is false, causing the logic to fall back to `index.push` and failing the test.
   - Client clocks on physical devices are prone to flapping, timezone adjustments, and manual clock changes. Relying on clock comparison can produce non-deterministic behavior.
   - Sorting the entire index array by `created_at` would reorder unrelated peer bookings (e.g. Booking B, Booking C), violating arrival fairness.
   - `firstIndex` splice preserves local ordering for the affected booking while leaving all other bookings at their exact queue positions.

---

## 3. Caveats

- **No Caveats.**
- The outbox index operates under a serialized mutex lock (`locked(...)`), ensuring atomic read-modify-write semantics for `outbox:index` and preventing race conditions between concurrent `enqueue`, `requeueDead`, and `replay` calls.

---

## 4. Conclusion & Recommended Action Plan

### 4.1 Recommended Code Change in `apps/provider/lib/outbox.ts`
Replace lines 548-557 in `apps/provider/lib/outbox.ts`:
```ts
// BEFORE (Buggy):
        const index = await readIndex();
        if (!index.some((item) => item.id === id)) {
          index.push({
            ...meta,
            attempts: 0,
            next_attempt_at: null,
            last_error: null,
          });
          await store.set(INDEX_KEY, index);
        }

// AFTER (Fix):
        const index = await readIndex();
        if (!index.some((item) => item.id === id)) {
          const requeuedMeta: OutboxMeta = {
            ...meta,
            attempts: 0,
            next_attempt_at: null,
            last_error: null,
          };
          const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
          if (firstIndex !== -1) {
            index.splice(firstIndex, 0, requeuedMeta);
          } else {
            index.push(requeuedMeta);
          }
          await store.set(INDEX_KEY, index);
        }
```

### 4.2 Updating `tests/e2e-provider-apk/adversarial-milestone1.test.ts`
In `tests/e2e-provider-apk/adversarial-milestone1.test.ts`, update lines 248-255:
```ts
// BEFORE:
    // EMPIRICAL DEFECT CONFIRMED:
    // Expected FIFO order per booking: a1 (in_progress) THEN a2 (completed).
    // Actual implementation behavior: requeueDead executes index.push(), which appends a1 to the
    // END of the queue. Consequently, a2 (completed) is attempted BEFORE a1 (in_progress)!
    // In production, sending completed before in_progress fails transition check with 400 invalid_status_transition.
    expect(seenReplay[0].id).toBe('a2');
    expect(seenReplay[1].id).toBe('a1');

// AFTER:
    // FIFO order per booking preserved: a1 (in_progress) THEN a2 (completed)
    expect(seenReplay[0].id).toBe('a1');
    expect(seenReplay[1].id).toBe('a2');
```

### 4.3 Locking Unit Tests for `apps/provider/lib/outbox.test.ts`
Add the following unit tests directly after line 160 in `apps/provider/lib/outbox.test.ts`:
```ts
  it('preserves strict per-booking FIFO order when requeuing dead letter before held successors', async () => {
    // Booking A has chained events: a1 (start with invalid code) and a2 (complete).
    // Booking B has an independent event b1.
    const box = createOutbox(
      memoryStore([
        status('a1', 'BookingA', 'in_progress', '0000'),
        completion('a2', 'BookingA'),
        status('b1', 'BookingB', 'on_the_way'),
      ]),
    );

    // Initial replay: a1 fails with invalid_start_code; b1 succeeds.
    // a1 is quarantined to dead-letter; a2 remains held in live index.
    const firstPass = await box.replay(async (entry) => {
      if (entry.id === 'a1') return { kind: 'needs_attention', error: 'invalid_start_code' };
      return 'applied';
    });

    expect(firstPass.applied).toEqual(['BookingB']);
    expect(firstPass.needsAttention).toEqual([
      { booking_id: 'BookingA', entry_id: 'a1', error: 'invalid_start_code' },
    ]);
    expect((await box.list()).map((m) => m.id)).toEqual(['a2']);
    expect((await box.listDead('BookingA')).map((m) => m.id)).toEqual(['a1']);

    // Provider corrects start code and requeues a1.
    const requeued = await box.requeueDead('a1', { start_code: '4321' });
    expect(requeued).toBe(true);

    // Invariant: in live outbox index, a1 MUST be positioned ahead of a2!
    const liveIndex = await box.list();
    expect(liveIndex.map((m) => m.id)).toEqual(['a1', 'a2']);

    // Replay executes strictly in FIFO order: a1 (in_progress) before a2 (complete)
    const executionOrder: string[] = [];
    let bookingAStatus = 'arrived';

    const secondPass = await box.replay(async (entry) => {
      executionOrder.push(entry.id);
      if (entry.id === 'a1') {
        if (bookingAStatus !== 'arrived') {
          return { kind: 'needs_attention', error: 'invalid_status_transition' };
        }
        bookingAStatus = 'in_progress';
        return 'applied';
      }
      if (entry.id === 'a2') {
        if (bookingAStatus !== 'in_progress') {
          // If a2 was attempted before a1, status transition check fails
          return { kind: 'needs_attention', error: 'invalid_status_transition' };
        }
        bookingAStatus = 'completed';
        return 'applied';
      }
      return 'applied';
    });

    expect(secondPass.applied).toEqual(['BookingA']);
    expect(secondPass.needsAttention).toHaveLength(0);
    expect(executionOrder).toEqual(['a1', 'a2']);
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(0);
  });

  it('positions requeued entry ahead of its own booking without displacing peer bookings', async () => {
    // Interleaved queue: b1 (BookingB), a2 (BookingA), c1 (BookingC)
    const box = createOutbox(
      memoryStore([
        status('a1', 'BookingA', 'in_progress', '0000'),
        status('b1', 'BookingB', 'on_the_way'),
        completion('a2', 'BookingA'),
        status('c1', 'BookingC', 'on_the_way'),
      ]),
    );

    // a1 fails with invalid_start_code; b1 and c1 succeed
    await box.replay(async (entry) => {
      if (entry.id === 'a1') return { kind: 'needs_attention', error: 'invalid_start_code' };
      return 'applied';
    });

    // Live index now has only [a2]
    // Now simulate enqueue of another peer booking d1
    await box.enqueue(status('d1', 'BookingD', 'on_the_way'));
    // Live index is now [a2, d1]

    // Requeue a1: should be inserted before a2, NOT at the end after d1!
    await box.requeueDead('a1', { start_code: '9999' });

    const index = await box.list();
    expect(index.map((m) => m.id)).toEqual(['a1', 'a2', 'd1']);
  });
```

---

## 5. Verification Method

To independently verify after code modification:
1. Run outbox unit tests:
   ```bash
   npx vitest run apps/provider/lib/outbox.test.ts
   ```
   **Expected**: All tests pass, including the new tests asserting `executionOrder` is `['a1', 'a2']` and `index.map(m => m.id)` is `['a1', 'a2', 'd1']`.

2. Run adversarial milestone 1 test suite:
   ```bash
   npx vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts
   ```
   **Expected**: Scenario 1.4 passes with `expect(seenReplay[0].id).toBe('a1')` and `expect(seenReplay[1].id).toBe('a2')`.

3. Invalidation condition:
   If `requeueDead` inserts an entry after `a2` (e.g. `index.push`), `secondPass` will call `a2` while `bookingAStatus` is `'arrived'`, causing `invalid_status_transition` and failing the test assertions.
