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
} from './outbox';

const AT = '2026-09-09T10:00:00.000Z';

function status(
  id: string,
  booking_id: string,
  target: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled',
  start_code?: string,
): OutboxEntry {
  return {
    id,
    kind: 'status',
    booking_id,
    status: target,
    start_code,
    occurred_at: AT,
    created_at: AT,
  };
}

function completion(id: string, booking_id: string, photo?: Blob): OutboxEntry {
  return {
    id,
    kind: 'complete',
    booking_id,
    notes: 'Replaced the washer',
    photo,
    photo_name: photo ? 'proof.jpg' : undefined,
    occurred_at: AT,
    created_at: AT,
  };
}

describe('outbox replay', () => {
  it('sends FIFO per booking and removes applied entries', async () => {
    const box = createOutbox(
      memoryStore([status('a1', 'A', 'on_the_way'), status('a2', 'A', 'arrived')]),
    );
    const seen: string[] = [];
    const report = await box.replay(async (e) => {
      seen.push(e.id);
      return 'applied';
    });
    expect(seen).toEqual(['a1', 'a2']);
    expect(report.applied).toEqual(['A']);
    expect(await box.list()).toEqual([]);
  });

  it('halts a booking on a retryable failure but still drains the others', async () => {
    const box = createOutbox(
      memoryStore([
        status('a1', 'A', 'on_the_way'),
        status('a2', 'A', 'arrived'),
        status('b1', 'B', 'on_the_way'),
      ]),
    );
    const send = vi.fn<(e: OutboxEntry) => Promise<SendResult>>(async (e) =>
      e.booking_id === 'A' ? { kind: 'retry', error: 'network' } : 'applied',
    );
    const report = await box.replay(send, { now: 10_000, random: () => 0.5 });

    expect(send.mock.calls.map(([e]) => e.id)).toEqual(['a1', 'b1']);
    expect(report.halted).toBe(true);
    expect(report.retryAt).toBe(15_000); // now + 5s first backoff
    expect(report.applied).toEqual(['B']);

    const remaining = await box.list();
    expect(remaining.map((e) => e.id)).toEqual(['a1', 'a2']);
    expect(remaining[0]).toMatchObject({
      attempts: 1,
      next_attempt_at: 15_000,
      last_error: 'network',
    });
  });

  it('does not send an entry until its backoff has elapsed', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way')]));
    await box.replay(async () => ({ kind: 'retry', error: 'network' }), {
      now: 10_000,
      random: () => 0.5,
    });

    const send = vi.fn(async () => 'applied' as const);
    const parked = await box.replay(send, { now: 11_000 });
    expect(send).not.toHaveBeenCalled();
    expect(parked.halted).toBe(true);
    expect(parked.retryAt).toBe(15_000);

    const due = await box.replay(send, { now: 15_000 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(due.applied).toEqual(['A']);
    expect(await box.list()).toEqual([]);
  });

  it('honours Retry-After when it is longer than the backoff', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way')]));
    const report = await box.replay(
      async () => ({ kind: 'retry', error: 'rate_limited', retryAfterMs: 60_000 }),
      { now: 1_000, random: () => 0.5 },
    );
    expect(report.retryAt).toBe(61_000);
    expect((await box.list())[0].next_attempt_at).toBe(61_000);
  });

  it('moves a needs-attention entry to the dead store and holds its successors', async () => {
    const box = createOutbox(
      memoryStore([status('a1', 'A', 'in_progress'), status('a2', 'A', 'cancelled')]),
    );
    const send = vi.fn<(e: OutboxEntry) => Promise<SendResult>>(async () => ({
      kind: 'needs_attention',
      error: 'invalid_start_code',
    }));

    const report = await box.replay(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(report.needsAttention).toEqual([
      { booking_id: 'A', entry_id: 'a1', error: 'invalid_start_code' },
    ]);
    expect(await box.list()).toEqual([expect.objectContaining({ id: 'a2' })]);

    const dead = await box.listDead('A');
    expect(dead).toHaveLength(1);
    expect(dead[0]).toMatchObject({ id: 'a1', status: 'in_progress' });

    // The dead letter blocks the booking: a later pass must not skip past it.
    await box.replay(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await box.list()).map((e) => e.id)).toEqual(['a2']);
  });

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

  it('dismissDead discards an entry that will never be sent', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'arrived')]));
    await box.replay(async () => ({
      kind: 'needs_attention',
      error: 'invalid_status_transition',
    }));

    await box.dismissDead('a1');
    expect(await box.listDead()).toEqual([]);
    expect(await box.list()).toEqual([]);
  });

  it('treats duplicate as applied', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way')]));
    const report = await box.replay(async () => 'duplicate');
    expect(report.applied).toEqual(['A']);
    expect(await box.list()).toEqual([]);
  });

  it('turns a thrown send into a retry instead of dropping the entry', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way')]));
    const report = await box.replay(async () => {
      throw new Error('boom');
    });
    expect(report.halted).toBe(true);
    expect((await box.list())[0]).toMatchObject({ attempts: 1, last_error: 'send_failed' });
  });

  it('drops an index row whose payload is missing without inventing an update', async () => {
    const store = memoryStore([status('a1', 'A', 'on_the_way')]);
    // Simulate a torn delete: the index still lists the entry, its payload is gone.
    await store.del('outbox:entry:a1');
    const box = createOutbox(store);
    const send = vi.fn(async () => 'applied' as const);
    const report = await box.replay(send);

    expect(send).not.toHaveBeenCalled();
    expect(report.applied).toEqual([]);
    expect(await box.list()).toEqual([]);
  });

  it('preserves and reuses exact client_event_id from live attempt across queue and replay', async () => {
    const store = memoryStore();
    const box = createOutbox(store);
    const liveClientEventId = 'e0000000-0000-4000-8000-000000000001';

    // 1. Initial live attempt failed due to timeout -> queued with exact liveClientEventId
    await box.enqueue(status(liveClientEventId, 'booking-1', 'on_the_way'));

    const pending = await box.list();
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe(liveClientEventId);

    // 2. Replay sends the entry: verify send receives the exact same client_event_id
    const replayedIds: string[] = [];
    const report = await box.replay(async (entry) => {
      replayedIds.push(entry.id);
      // Server returns duplicate: true because the original live request actually reached DB
      return 'duplicate';
    });

    expect(replayedIds).toEqual([liveClientEventId]);
    expect(report.applied).toEqual(['booking-1']);
    expect(await box.list()).toHaveLength(0);
    expect(await store.get(`outbox:entry:${liveClientEventId}`)).toBeUndefined();
  });

  it('pauses the entire queue across multiple bookings on 401 without deleting any entries', async () => {
    const box = createOutbox(
      memoryStore([
        status('a1', 'BookingA', 'on_the_way'),
        status('b1', 'BookingB', 'on_the_way'),
      ]),
    );
    const seen: string[] = [];
    const report = await box.replay(async (entry) => {
      seen.push(entry.id);
      return { kind: 'auth' };
    });

    // Replay must halt immediately after the first 401 without touching BookingB
    expect(seen).toEqual(['a1']);
    expect(report.authRequired).toBe(true);
    expect(report.halted).toBe(true);

    // All entries must remain safely in the queue
    const remaining = await box.list();
    expect(remaining.map((e) => e.id)).toEqual(['a1', 'b1']);
    expect(remaining[0].attempts).toBe(0); // attempts not incremented on auth pause
  });
});

describe('outbox storage', () => {
  it('enqueue appends and remove deletes by id', async () => {
    const box = createOutbox(memoryStore());
    await box.enqueue(status('a1', 'A', 'on_the_way'));
    await box.enqueue(status('a2', 'A', 'arrived'));
    expect((await box.list()).map((e) => e.id)).toEqual(['a1', 'a2']);
    await box.remove('a1');
    expect((await box.list()).map((e) => e.id)).toEqual(['a2']);
  });

  it('keeps a completion photo in its own key and the index free of notes', async () => {
    const store = memoryStore();
    const box = createOutbox(store);
    const photo = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
    await box.enqueue(completion('c1', 'A', photo));

    const stored = await box.get('c1');
    expect(stored?.kind).toBe('complete');
    if (!stored || stored.kind !== 'complete') throw new Error('expected a completion entry');
    expect(stored).toMatchObject({ notes: 'Replaced the washer', photo_name: 'proof.jpg' });
    expect(stored.photo).toBeInstanceOf(Blob);
    expect(stored.photo?.size).toBe(photo.size);

    const meta = (await box.list())[0];
    expect(meta).toMatchObject({ kind: 'complete', status: 'completed' });
    expect(meta).not.toHaveProperty('notes');
    expect(meta).not.toHaveProperty('photo');
    expect(await store.get<Blob>('outbox:photo:c1')).toBeInstanceOf(Blob);

    await box.replay(async () => 'applied');
    expect(await store.get('outbox:photo:c1')).toBeUndefined();
    expect(await box.get('c1')).toBeNull();
  });

  it('surfaces a storage failure instead of pretending the event was queued', async () => {
    const failing: OutboxStore = {
      get: async () => undefined,
      set: async () => {
        throw new Error('QuotaExceededError');
      },
      del: async () => {},
    };
    const box = createOutbox(failing);
    await expect(box.enqueue(status('a1', 'A', 'on_the_way'))).rejects.toBeInstanceOf(
      OutboxUnavailableError,
    );
  });

  it('lists queue and dead letters per booking', async () => {
    const box = createOutbox(
      memoryStore([status('a1', 'A', 'on_the_way'), status('b1', 'B', 'arrived')]),
    );
    expect((await box.listForBooking('A')).map((e) => e.id)).toEqual(['a1']);
    expect(await box.hasPending('B')).toBe(true);
    expect(await box.hasPending('C')).toBe(false);
  });

  it('isolates entries under distinct keys and does not mutate peer entries on delete', async () => {
    const store = memoryStore();
    const box = createOutbox(store);

    await box.enqueue(status('entry-1', 'BookingA', 'on_the_way'));
    await box.enqueue(status('entry-2', 'BookingB', 'arrived'));

    // Independent storage keys exist
    expect(await store.get('outbox:entry:entry-1')).toBeDefined();
    expect(await store.get('outbox:entry:entry-2')).toBeDefined();

    // Removing entry-1 leaves entry-2 completely intact
    await box.remove('entry-1');
    expect(await store.get('outbox:entry:entry-1')).toBeUndefined();
    expect(await store.get('outbox:entry:entry-2')).toBeDefined();
    expect((await box.list()).map((e) => e.id)).toEqual(['entry-2']);
  });

  it('cleans up partial writes if index write fails during enqueue', async () => {
    const map = new Map<string, unknown>();
    const partialFailStore: OutboxStore = {
      async get<T>(key: string) {
        return map.get(key) as T | undefined;
      },
      async set(key: string, value: unknown) {
        if (key === 'outbox:index') throw new Error('QuotaExceededError');
        map.set(key, value);
      },
      async del(key: string) {
        map.delete(key);
      },
    };

    const box = createOutbox(partialFailStore);
    const photo = new Blob(['bytes'], { type: 'image/jpeg' });
    await expect(box.enqueue(completion('c-fail', 'BookingA', photo))).rejects.toBeInstanceOf(
      OutboxUnavailableError,
    );

    // Ensure orphan keys are rolled back
    expect(map.get('outbox:entry:c-fail')).toBeUndefined();
    expect(map.get('outbox:photo:c-fail')).toBeUndefined();
  });

  it('supports legacy outbox:<id> keys transparently', async () => {
    const store = memoryStore();
    const box = createOutbox(store);

    // Seed legacy outbox:legacy-1 key directly into store
    await store.set('outbox:legacy-1', {
      id: 'legacy-1',
      kind: 'status',
      booking_id: 'BookingA',
      status: 'on_the_way',
      occurred_at: AT,
      created_at: AT,
    });
    await store.set('outbox:index', [
      {
        id: 'legacy-1',
        booking_id: 'BookingA',
        kind: 'status',
        status: 'on_the_way',
        created_at: AT,
        attempts: 0,
        next_attempt_at: null,
        last_error: null,
      },
    ]);

    const entry = await box.get('legacy-1');
    expect(entry).not.toBeNull();
    expect(entry?.id).toBe('legacy-1');

    await box.remove('legacy-1');
    expect(await store.get('outbox:legacy-1')).toBeUndefined();
    expect(await box.list()).toHaveLength(0);
  });

  it('isolates photo blobs under distinct keys and deletes photo on completion removal', async () => {
    const store = memoryStore();
    const box = createOutbox(store);
    const photo1 = new Blob(['photo-1'], { type: 'image/jpeg' });
    const photo2 = new Blob(['photo-2'], { type: 'image/jpeg' });

    await box.enqueue(completion('c1', 'BookingA', photo1));
    await box.enqueue(completion('c2', 'BookingB', photo2));

    expect(await store.get('outbox:photo:c1')).toBeDefined();
    expect(await store.get('outbox:photo:c2')).toBeDefined();

    await box.remove('c1');
    expect(await store.get('outbox:photo:c1')).toBeUndefined();
    expect(await store.get('outbox:photo:c2')).toBeDefined();
    expect((await box.list()).map((e) => e.id)).toEqual(['c2']);
  });

  it('keeps photos distinct in dead letter store on dismissal', async () => {
    const store = memoryStore();
    const box = createOutbox(store);
    const photo = new Blob(['photo-dead'], { type: 'image/jpeg' });

    await box.enqueue(completion('c-dead', 'BookingA', photo));
    await box.replay(async () => ({ kind: 'needs_attention', error: 'photo_corrupt' }));

    expect(await store.get('outbox:dead:photo:c-dead')).toBeDefined();
    await box.dismissDead('c-dead');
    expect(await store.get('outbox:dead:photo:c-dead')).toBeUndefined();
    expect(await store.get('outbox:dead:entry:c-dead')).toBeUndefined();
  });
});

describe('classifyReply', () => {
  const base = { status: 200, ok: true };

  it('treats a 2xx as applied and a duplicate body as duplicate', () => {
    expect(classifyReply(base)).toBe('applied');
    expect(classifyReply({ ...base, body: { duplicate: true } })).toBe('duplicate');
  });

  it('pauses the queue on 401', () => {
    expect(classifyReply({ status: 401, ok: false })).toEqual({ kind: 'auth' });
  });

  it('retries 408, 429 and 5xx with Retry-After', () => {
    for (const status of [408, 429, 500, 503]) {
      expect(classifyReply({ status, ok: false, retryAfterMs: 30_000 })).toEqual({
        kind: 'retry',
        error: `http_${status}`,
        retryAfterMs: 30_000,
      });
    }
  });

  it('accepts an invalid_status_transition when the server is already at the target', () => {
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'arrived',
        targetStatus: 'on_the_way',
      }),
    ).toBe('applied');
  });

  it('keeps a genuinely stale transition for the provider to resolve', () => {
    expect(
      classifyReply({
        status: 400,
        ok: false,
        body: { error: 'invalid_status_transition' },
        serverStatus: 'assigned',
        targetStatus: 'arrived',
      }),
    ).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });
  });

  it('sends a bad start code to needs-attention rather than retrying forever', () => {
    expect(classifyReply({ status: 400, ok: false, body: { error: 'invalid_start_code' } })).toEqual(
      { kind: 'needs_attention', error: 'invalid_start_code' },
    );
  });

  it('classifies all HTTP error codes correctly across 2xx, 4xx, 5xx', () => {
    // 201 Created / 204 No Content
    expect(classifyReply({ status: 201, ok: true })).toBe('applied');
    expect(classifyReply({ status: 204, ok: true })).toBe('applied');

    // 429 without retry-after
    expect(classifyReply({ status: 429, ok: false })).toEqual({
      kind: 'retry',
      error: 'http_429',
      retryAfterMs: undefined,
    });

    // 502 Bad Gateway / 504 Gateway Timeout
    expect(classifyReply({ status: 502, ok: false })).toEqual({
      kind: 'retry',
      error: 'http_502',
      retryAfterMs: undefined,
    });
    expect(classifyReply({ status: 504, ok: false })).toEqual({
      kind: 'retry',
      error: 'http_504',
      retryAfterMs: undefined,
    });

    // 403 Forbidden & 404 Not Found (terminal client errors)
    expect(classifyReply({ status: 403, ok: false, body: { error: 'forbidden' } })).toEqual({
      kind: 'needs_attention',
      error: 'forbidden',
    });
    expect(classifyReply({ status: 404, ok: false, body: { error: 'booking_not_found' } })).toEqual({
      kind: 'needs_attention',
      error: 'booking_not_found',
    });
    expect(classifyReply({ status: 422, ok: false, body: { error: 'unprocessable_entity' } })).toEqual({
      kind: 'needs_attention',
      error: 'unprocessable_entity',
    });
  });
});

describe('isAtOrPastStatus', () => {
  it('compares lifecycle rank, not string equality', () => {
    expect(isAtOrPastStatus('arrived', 'on_the_way')).toBe(true);
    expect(isAtOrPastStatus('on_the_way', 'arrived')).toBe(false);
    expect(isAtOrPastStatus('completed', 'arrived')).toBe(true);
    expect(isAtOrPastStatus('assigned', 'pending_match')).toBe(true);
  });

  it('does not let a cancellation satisfy a queued completion', () => {
    expect(isAtOrPastStatus('cancelled', 'completed')).toBe(false);
  });

  it('treats a completed booking as already cancelled for a queued cancel', () => {
    expect(isAtOrPastStatus('completed', 'cancelled')).toBe(true);
  });
});

describe('backoffDelay', () => {
  it('doubles from 5s and caps at 5 minutes', () => {
    expect(backoffDelay(1, () => 0.5)).toBe(5_000);
    expect(backoffDelay(2, () => 0.5)).toBe(10_000);
    expect(backoffDelay(3, () => 0.5)).toBe(20_000);
    expect(backoffDelay(20, () => 0.5)).toBe(300_000);
  });

  it('jitters by at most 20%', () => {
    expect(backoffDelay(2, () => 0)).toBe(8_000);
    expect(backoffDelay(2, () => 1)).toBe(12_000);
  });
});
