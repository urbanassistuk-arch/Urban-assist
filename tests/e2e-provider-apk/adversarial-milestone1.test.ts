import { describe, expect, it, vi } from 'vitest';
import {
  backoffDelay,
  classifyReply,
  createOutbox,
  isAtOrPastStatus,
  memoryStore,
  OutboxUnavailableError,
  type OutboxEntry,
  type OutboxStore,
  type SendResult,
} from '../../apps/provider/lib/outbox';

const ISO_NOW = '2026-11-02T10:00:00.000Z';

function makeStatus(
  id: string,
  bookingId: string,
  target: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
  startCode?: string,
): OutboxEntry {
  return {
    id,
    kind: 'status',
    booking_id: bookingId,
    status: target,
    start_code: startCode,
    occurred_at: ISO_NOW,
    created_at: ISO_NOW,
  };
}

function makeComplete(id: string, bookingId: string, photo?: Blob): OutboxEntry {
  return {
    id,
    kind: 'complete',
    booking_id: bookingId,
    notes: 'Adversarial stress test completion',
    photo,
    photo_name: photo ? 'photo.jpg' : undefined,
    occurred_at: ISO_NOW,
    created_at: ISO_NOW,
  };
}

describe('ADVERSARIAL STRESS TEST: Outbox Error Classification Boundaries', () => {
  it('1.1 - 400 invalid_status_transition edge matrix', () => {
    // Server is at or ahead of target status -> must classify as applied
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'arrived',
        targetStatus: 'on_the_way',
      }),
    ).toBe('applied');

    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'completed',
        targetStatus: 'on_the_way',
      }),
    ).toBe('applied');

    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'in_progress',
        targetStatus: 'in_progress',
      }),
    ).toBe('applied');

    // Server is behind target status -> must classify as needs_attention (not applied)
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'assigned',
        targetStatus: 'arrived',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });

    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'on_the_way',
        targetStatus: 'completed',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });

    // Missing, null, or unknown server/target status must fail safe to needs_attention
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: null,
        targetStatus: 'arrived',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });

    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'unrecognized_state',
        targetStatus: 'arrived',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });

    // Cancelled / completed boundary
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'completed',
        targetStatus: 'cancelled',
      }),
    ).toBe('applied');

    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'cancelled',
        targetStatus: 'completed',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });
  });

  it('1.2 - Start code error classifications route to needs_attention', () => {
    for (const code of ['invalid_start_code', 'start_code_required', 'start_code_already_verified']) {
      expect(
        classifyReply({
          status: 400,
          ok: false,
          body: { error: code },
        }),
      ).toEqual({ kind: 'needs_attention', error: code });
    }
  });

  it('1.3 - 401 Unauthorized halts entire multi-booking queue without dropping or dead-lettering entries', async () => {
    // 3 distinct bookings, 2 entries each (6 total)
    const store = memoryStore([
      makeStatus('a1', 'BookingA', 'on_the_way'),
      makeStatus('a2', 'BookingA', 'arrived'),
      makeStatus('b1', 'BookingB', 'on_the_way'),
      makeStatus('b2', 'BookingB', 'arrived'),
      makeStatus('c1', 'BookingC', 'on_the_way'),
      makeStatus('c2', 'BookingC', 'arrived'),
    ]);
    const box = createOutbox(store);

    const sendMock = vi.fn(async (_entry: OutboxEntry): Promise<SendResult> => {
      // First call hits 401
      return { kind: 'auth' };
    });

    const report = await box.replay(sendMock);

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(report.authRequired).toBe(true);
    expect(report.halted).toBe(true);
    expect(report.applied).toEqual([]);
    expect(report.needsAttention).toEqual([]);

    // Strict Invariant: All 6 entries MUST be preserved in the queue
    const remaining = await box.list();
    expect(remaining).toHaveLength(6);
    expect(remaining.map((m) => m.id)).toEqual(['a1', 'a2', 'b1', 'b2', 'c1', 'c2']);

    // Dead letter store MUST be empty
    const dead = await box.listDead();
    expect(dead).toHaveLength(0);
  });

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

    // BookingA failed at a1, a2 must NOT have been called
    expect(sendMock).toHaveBeenCalledTimes(3); // a1, b1, b2
    expect(sendMock.mock.calls.map(([e]) => e.id)).toEqual(['a1', 'b1', 'b2']);

    expect(report.applied).toEqual(['BookingB']);
    expect(report.needsAttention).toEqual([
      { booking_id: 'BookingA', entry_id: 'a1', error: 'invalid_start_code' },
    ]);

    // a1 is in dead letter, a2 remains in live queue waiting
    const deadA = await box.listDead('BookingA');
    expect(deadA).toHaveLength(1);
    expect(deadA[0].id).toBe('a1');

    const live = await box.list();
    expect(live).toHaveLength(1);
    expect(live[0].id).toBe('a2');

    // A second replay while a1 is dead must NOT attempt a2
    const sendSecond = vi.fn(async () => 'applied' as const);
    const report2 = await box.replay(sendSecond);
    expect(sendSecond).not.toHaveBeenCalled();
    expect(report2.applied).toEqual([]);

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
    // FIFO order per booking preserved: a1 (in_progress) THEN a2 (completed)
    expect(seenReplay[0].id).toBe('a1');
    expect(seenReplay[1].id).toBe('a2');

    // Live and dead queues are now 100% clean
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(0);
  });

  it('1.5 - Storage failure / QuotaExceeded during enqueue triggers atomic rollback', async () => {
    const rawMap = new Map<string, unknown>();
    let throwOnIndex = false;

    const faultyStore: OutboxStore = {
      async get<T>(key: string) {
        const val = rawMap.get(key);
        return val ? (structuredClone(val) as T) : undefined;
      },
      async set(key: string, value: unknown) {
        if (throwOnIndex && key === 'outbox:index') {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        rawMap.set(key, value);
      },
      async del(key: string) {
        rawMap.delete(key);
      },
    };

    const box = createOutbox(faultyStore);

    // Normal enqueue succeeds
    await box.enqueue(makeStatus('good-1', 'Booking1', 'on_the_way'));
    expect(rawMap.has('outbox:entry:good-1')).toBe(true);
    expect(await box.list()).toHaveLength(1);

    // Enqueue with simulated QuotaExceeded during index update
    throwOnIndex = true;
    const photo = new Blob(['sample-photo-data'], { type: 'image/jpeg' });
    await expect(box.enqueue(makeComplete('fail-2', 'Booking1', photo))).rejects.toThrow(
      OutboxUnavailableError,
    );

    // Assert: Rollback cleaned up the partially written entry and photo keys
    expect(rawMap.has('outbox:entry:fail-2')).toBe(false);
    expect(rawMap.has('outbox:photo:fail-2')).toBe(false);

    // Assert: outbox:index contains only good-1, fail-2 was NOT added
    throwOnIndex = false;
    const index = await box.list();
    expect(index).toHaveLength(1);
    expect(index[0].id).toBe('good-1');
  });
});

describe('ADVERSARIAL STRESS TEST: Storage Key Compatibility & Dual Cleanup', () => {
  it('2.1 - Transparently loads, replays, and cleans legacy outbox:<id> keys without :entry:', async () => {
    const rawMap = new Map<string, unknown>();

    const legacyStore: OutboxStore = {
      async get<T>(key: string) {
        return rawMap.get(key) as T | undefined;
      },
      async set(key: string, value: unknown) {
        rawMap.set(key, value);
      },
      async del(key: string) {
        rawMap.delete(key);
      },
    };

    const legacyId = '77777777-7777-7777-7777-777777777777';
    const modernId = '88888888-8888-8888-8888-888888888888';

    // Seed index
    rawMap.set('outbox:index', [
      {
        id: legacyId,
        booking_id: 'LegacyBooking',
        kind: 'status',
        status: 'on_the_way',
        created_at: ISO_NOW,
        attempts: 0,
        next_attempt_at: null,
        last_error: null,
      },
      {
        id: modernId,
        booking_id: 'ModernBooking',
        kind: 'complete',
        status: 'completed',
        created_at: ISO_NOW,
        attempts: 0,
        next_attempt_at: null,
        last_error: null,
      },
    ]);

    // Legacy entry stored at outbox:<id>
    rawMap.set(`outbox:${legacyId}`, {
      id: legacyId,
      kind: 'status',
      booking_id: 'LegacyBooking',
      status: 'on_the_way',
      occurred_at: ISO_NOW,
      created_at: ISO_NOW,
    });

    // Modern entry stored at outbox:entry:<id> + outbox:photo:<id>
    const photoBlob = new Blob(['image-bytes'], { type: 'image/jpeg' });
    rawMap.set(`outbox:entry:${modernId}`, {
      id: modernId,
      kind: 'complete',
      booking_id: 'ModernBooking',
      notes: 'Completed',
      occurred_at: ISO_NOW,
      created_at: ISO_NOW,
    });
    rawMap.set(`outbox:photo:${modernId}`, photoBlob);

    const box = createOutbox(legacyStore);

    // 1. Verify get() transparently loads legacy format
    const loadedLegacy = await box.get(legacyId);
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.id).toBe(legacyId);
    expect(loadedLegacy?.booking_id).toBe('LegacyBooking');

    // 2. Verify get() loads modern format with photo
    const loadedModern = await box.get(modernId);
    expect(loadedModern).not.toBeNull();
    expect(loadedModern?.id).toBe(modernId);
    expect(loadedModern?.kind === 'complete' && loadedModern.photo).toBeDefined();

    // 3. Replay both entries
    const seenIds: string[] = [];
    const report = await box.replay(async (entry) => {
      seenIds.push(entry.id);
      return 'applied';
    });

    expect(report.applied).toEqual(['LegacyBooking', 'ModernBooking']);
    expect(seenIds).toEqual([legacyId, modernId]);

    // 4. Assert: BOTH legacy and modern keys are completely removed
    expect(rawMap.has(`outbox:${legacyId}`)).toBe(false);
    expect(rawMap.has(`outbox:entry:${legacyId}`)).toBe(false);
    expect(rawMap.has(`outbox:entry:${modernId}`)).toBe(false);
    expect(rawMap.has(`outbox:photo:${modernId}`)).toBe(false);
    expect(await box.list()).toHaveLength(0);
  });

  it('2.2 - Legacy dead letter loading and cleanup', async () => {
    const rawMap = new Map<string, unknown>();
    const store: OutboxStore = {
      async get<T>(key: string) {
        return rawMap.get(key) as T | undefined;
      },
      async set(key: string, value: unknown) {
        rawMap.set(key, value);
      },
      async del(key: string) {
        rawMap.delete(key);
      },
    };

    const deadLegacyId = '99999999-9999-9999-9999-999999999999';
    rawMap.set('outbox:dead:index', [
      {
        id: deadLegacyId,
        booking_id: 'DeadBooking',
        kind: 'status',
        status: 'in_progress',
        created_at: ISO_NOW,
        attempts: 1,
        next_attempt_at: null,
        last_error: 'invalid_start_code',
      },
    ]);
    rawMap.set(`outbox:dead:${deadLegacyId}`, {
      id: deadLegacyId,
      kind: 'status',
      booking_id: 'DeadBooking',
      status: 'in_progress',
      start_code: '1111',
      occurred_at: ISO_NOW,
      created_at: ISO_NOW,
    });

    const box = createOutbox(store);
    const deadList = await box.listDead();
    expect(deadList).toHaveLength(1);
    expect(deadList[0].id).toBe(deadLegacyId);

    // Dismiss dead entry
    await box.dismissDead(deadLegacyId);
    expect(await box.listDead()).toHaveLength(0);
    expect(rawMap.has(`outbox:dead:${deadLegacyId}`)).toBe(false);
    expect(rawMap.has(`outbox:dead:entry:${deadLegacyId}`)).toBe(false);
  });
});

describe('ADVERSARIAL STRESS TEST: Realtime Status Filtering & Optimistic Lock Invariants', () => {
  it('3.1 - Discards stale server status updates when local optimistic status is ahead', () => {
    // Simulate UI component state machine
    let bookingState: { status: string; queued: boolean } = {
      status: 'arrived', // Optimistic swipe
      queued: true,
    };
    let pendingTarget: string | null = 'arrived';

    function handleRealtimeUpdate(incoming: { status: string }) {
      if (pendingTarget && !isAtOrPastStatus(incoming.status, pendingTarget)) {
        // Discard older incoming status from slow server replication
        bookingState = { ...bookingState, queued: true };
        return;
      }
      // Server caught up or passed target
      pendingTarget = null;
      bookingState = { ...bookingState, status: incoming.status, queued: false };
    }

    // 1. Slow replication transmits 'assigned' -> MUST BE DISCARDED
    handleRealtimeUpdate({ status: 'assigned' });
    expect(bookingState.status).toBe('arrived');
    expect(bookingState.queued).toBe(true);
    expect(pendingTarget).toBe('arrived');

    // 2. Slow replication transmits 'on_the_way' -> MUST BE DISCARDED
    handleRealtimeUpdate({ status: 'on_the_way' });
    expect(bookingState.status).toBe('arrived');
    expect(bookingState.queued).toBe(true);
    expect(pendingTarget).toBe('arrived');

    // 3. Server confirmation arrives: 'arrived' -> ACCEPTED
    handleRealtimeUpdate({ status: 'arrived' });
    expect(bookingState.status).toBe('arrived');
    expect(bookingState.queued).toBe(false);
    expect(pendingTarget).toBeNull();

    // 4. Subsequent server advancement: 'in_progress' -> ACCEPTED
    handleRealtimeUpdate({ status: 'in_progress' });
    expect(bookingState.status).toBe('in_progress');
    expect(bookingState.queued).toBe(false);
  });

  it('3.2 - VULNERABILITY AUDIT: Firestore subscribeToBookingStatus onEvents unshielded status regression', () => {
    // In apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522:
    // onEvents(events) {
    //   const latest = events.at(-1);
    //   if (latest && active) {
    //     setBooking((current) => ({ ...(current ?? {}), status: latest.status }));
    //   }
    // }
    //
    // Notice that while the Supabase postgres_changes listener (lines 453-469) was
    // guarded with pendingTargetRef and isAtOrPastStatus, the Firestore status listener
    // was NOT guarded and directly overwrites booking.status!

    let bookingState: { status: string; queued: boolean } = {
      status: 'arrived', // Optimistic status
      queued: true,
    };
    const pendingTarget = 'arrived';

    // The unshielded Firestore handler from line 517:
    function firestoreOnEventsUnshielded(events: { status: string }[]) {
      const latest = events.at(-1);
      if (latest) {
        bookingState = { ...bookingState, status: latest.status };
      }
    }

    // A stale status arrives from Firestore status stream:
    firestoreOnEventsUnshielded([{ status: 'on_the_way' }]);

    // Demonstrating the bug: optimistic status is clobbered back to 'on_the_way'
    const statusWasClobbered = bookingState.status === 'on_the_way';
    expect(statusWasClobbered).toBe(true); // Proves the vulnerability exists in line 517

    // The required shielded handler (e.g. using applyServerBooking or pendingTargetRef guard):
    function firestoreOnEventsShielded(events: { status: string }[]) {
      const latest = events.at(-1);
      if (latest) {
        if (pendingTarget && !isAtOrPastStatus(latest.status, pendingTarget)) {
          // Guarded: discard older incoming status
          return;
        }
        bookingState = { ...bookingState, status: latest.status, queued: false };
      }
    }

    // Reset to optimistic arrived
    bookingState = { status: 'arrived', queued: true };
    firestoreOnEventsShielded([{ status: 'on_the_way' }]);
    expect(bookingState.status).toBe('arrived'); // Guarded behavior protects optimistic status
  });
});
