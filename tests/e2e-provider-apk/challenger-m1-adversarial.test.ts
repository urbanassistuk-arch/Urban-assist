import { describe, expect, it } from 'vitest';
import {
  createOutbox,
  memoryStore,
  isAtOrPastStatus,
  type OutboxEntry,
} from '../../apps/provider/lib/outbox';

describe('EMPIRICAL ADVERSARIAL CHALLENGER: Stress & Boundary Harness', () => {
  it('Scenario 1: Complex Multi-Booking Interleaving with Dead Letters & Requeuing', async () => {
    const store = memoryStore();
    const box = createOutbox(store);

    // 3 bookings: B1, B2, B3
    // Queue events in interleaved order
    await box.enqueue({ id: 'b1-start', booking_id: 'B1', kind: 'status', status: 'in_progress', start_code: '0000', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });
    await box.enqueue({ id: 'b2-otw', booking_id: 'B2', kind: 'status', status: 'on_the_way', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });
    await box.enqueue({ id: 'b1-comp', booking_id: 'B1', kind: 'complete', notes: 'Done', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });
    await box.enqueue({ id: 'b3-start', booking_id: 'B3', kind: 'status', status: 'in_progress', start_code: '0000', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });
    await box.enqueue({ id: 'b2-arr', booking_id: 'B2', kind: 'status', status: 'arrived', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });
    await box.enqueue({ id: 'b3-comp', booking_id: 'B3', kind: 'complete', notes: 'Done', occurred_at: new Date().toISOString(), created_at: new Date().toISOString() });

    // First replay: B1 and B3 fail on invalid start code. B2 proceeds.
    const history1: string[] = [];
    const rep1 = await box.replay(async (entry) => {
      history1.push(entry.id);
      if (entry.id === 'b1-start' || entry.id === 'b3-start') {
        return { kind: 'needs_attention', error: 'invalid_start_code' };
      }
      return 'applied';
    });

    expect(rep1.applied).toEqual(['B2']);
    expect(rep1.needsAttention).toHaveLength(2);
    expect(history1).toEqual(['b1-start', 'b2-otw', 'b2-arr', 'b3-start']);

    // Successors (b1-comp and b3-comp) remained in live queue; b1-start and b3-start are in dead
    const dead1 = await box.listDead('B1');
    const dead3 = await box.listDead('B3');
    expect(dead1).toHaveLength(1);
    expect(dead1[0].id).toBe('b1-start');
    expect(dead3).toHaveLength(1);
    expect(dead3[0].id).toBe('b3-start');

    const livePending = await box.list();
    expect(livePending.map((e) => e.id)).toEqual(['b1-comp', 'b3-comp']);

    // While dead, replay should do nothing
    const history2: string[] = [];
    await box.replay(async (e) => {
      history2.push(e.id);
      return 'applied';
    });
    expect(history2).toHaveLength(0);

    // Now requeue B1 with corrected code
    const requeuedB1 = await box.requeueDead('b1-start', { start_code: '1234' });
    expect(requeuedB1).toBe(true);

    // Assert B1 is now at the head of B1's events, ahead of b1-comp, while B3 remains held!
    const liveAfterB1 = await box.list();
    expect(liveAfterB1.map((e) => e.id)).toEqual(['b1-start', 'b1-comp', 'b3-comp']);

    // Replay should process B1 completely, and B3 should STILL be blocked
    const history3: string[] = [];
    const b1StatusTransitions: string[] = [];
    const rep3 = await box.replay(async (entry) => {
      history3.push(entry.id);
      if (entry.id === 'b1-start') {
        expect(entry.start_code).toBe('1234');
        b1StatusTransitions.push('in_progress');
        return 'applied';
      }
      if (entry.id === 'b1-comp') {
        expect(b1StatusTransitions).toEqual(['in_progress']); // FIFO guaranteed
        b1StatusTransitions.push('completed');
        return 'applied';
      }
      return 'applied';
    });

    expect(rep3.applied).toEqual(['B1']);
    expect(history3).toEqual(['b1-start', 'b1-comp']);
    expect(b1StatusTransitions).toEqual(['in_progress', 'completed']);

    // Now requeue B3
    await box.requeueDead('b3-start', { start_code: '5678' });
    const history4: string[] = [];
    const b3Transitions: string[] = [];
    const rep4 = await box.replay(async (entry) => {
      history4.push(entry.id);
      if (entry.id === 'b3-start') {
        b3Transitions.push('in_progress');
        return 'applied';
      }
      if (entry.id === 'b3-comp') {
        expect(b3Transitions).toEqual(['in_progress']); // FIFO guaranteed
        b3Transitions.push('completed');
        return 'applied';
      }
      return 'applied';
    });

    expect(rep4.applied).toEqual(['B3']);
    expect(history4).toEqual(['b3-start', 'b3-comp']);
    expect(b3Transitions).toEqual(['in_progress', 'completed']);

    // Total queues empty
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(0);
  });

  it('Scenario 2: Single-Entry Dead Letter Requeue', async () => {
    const store = memoryStore();
    const box = createOutbox(store);

    await box.enqueue({
      id: 'solo-1',
      booking_id: 'SoloBooking',
      kind: 'status',
      status: 'in_progress',
      start_code: '9999',
      occurred_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    // Replay fails
    await box.replay(async () => ({ kind: 'needs_attention', error: 'invalid_start_code' }));

    // Live queue is empty
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(1);

    // Requeue
    const requeued = await box.requeueDead('solo-1', { start_code: '4321' });
    expect(requeued).toBe(true);

    // Live queue has solo-1
    const live = await box.list();
    expect(live).toHaveLength(1);
    expect(live[0].id).toBe('solo-1');

    // Replay succeeds
    let replayedEntry: OutboxEntry | null = null;
    const rep = await box.replay(async (e) => {
      replayedEntry = e;
      return 'applied';
    });
    expect(rep.applied).toEqual(['SoloBooking']);
    expect(replayedEntry?.start_code).toBe('4321');
    expect(await box.list()).toHaveLength(0);
  });

  it('Scenario 3: Dismiss Dead Letter & Successor Error Trapping', async () => {
    const store = memoryStore();
    const box = createOutbox(store);

    await box.enqueue({
      id: 'd-step1',
      booking_id: 'DismissBooking',
      kind: 'status',
      status: 'in_progress',
      start_code: '0000',
      occurred_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });
    await box.enqueue({
      id: 'd-step2',
      booking_id: 'DismissBooking',
      kind: 'complete',
      notes: 'Done',
      occurred_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    // step1 fails to dead letter
    await box.replay(async (e) => {
      if (e.id === 'd-step1') return { kind: 'needs_attention', error: 'invalid_start_code' };
      return 'applied';
    });

    // Provider decides to DISMISS dead letter instead of correcting code
    await box.dismissDead('d-step1');
    expect(await box.listDead()).toHaveLength(0);

    // Live queue still has d-step2
    const live = await box.list();
    expect(live).toHaveLength(1);
    expect(live[0].id).toBe('d-step2');

    // Next replay: d-step2 is attempted. Server rejects because booking is still at arrived.
    const rep = await box.replay(async (e) => {
      expect(e.id).toBe('d-step2');
      return { kind: 'needs_attention', error: 'invalid_status_transition' };
    });

    expect(rep.needsAttention).toHaveLength(1);
    expect(rep.needsAttention[0].entry_id).toBe('d-step2');
    expect(await box.list()).toHaveLength(0);
    expect(await box.listDead()).toHaveLength(1);
    expect((await box.listDead())[0].id).toBe('d-step2');
  });

  it('Scenario 4: Firestore Realtime Status Stream Full Lifecycle', () => {
    let currentBooking: { id: string; status: string; queued: boolean } = {
      id: 'bk-1',
      status: 'assigned',
      queued: false,
    };
    let pendingTarget: string | null = null;
    const active = true;

    function onFirestoreEvents(events: { status: string }[]) {
      const latest = events.at(-1);
      if (!latest || !active || typeof latest.status !== 'string') return;
      const target = pendingTarget;
      if (target && !isAtOrPastStatus(latest.status, target)) {
        currentBooking = { ...currentBooking, queued: true };
        return;
      }
      pendingTarget = null;
      currentBooking = { ...currentBooking, status: latest.status, queued: false };
    }

    // 1. Initial assigned
    expect(currentBooking.status).toBe('assigned');

    // 2. User swipes on_the_way optimistically
    pendingTarget = 'on_the_way';
    currentBooking = { ...currentBooking, status: 'on_the_way', queued: true };

    // Stale event arrives from Firestore
    onFirestoreEvents([{ status: 'assigned' }]);
    expect(currentBooking.status).toBe('on_the_way');
    expect(currentBooking.queued).toBe(true);

    // Server catches up
    onFirestoreEvents([{ status: 'on_the_way' }]);
    expect(currentBooking.status).toBe('on_the_way');
    expect(currentBooking.queued).toBe(false);
    expect(pendingTarget).toBeNull();

    // 3. User swipes arrived
    pendingTarget = 'arrived';
    currentBooking = { ...currentBooking, status: 'arrived', queued: true };

    // Multiple out-of-order / duplicate snapshots arrive
    onFirestoreEvents([{ status: 'assigned' }]);
    onFirestoreEvents([{ status: 'on_the_way' }]);
    expect(currentBooking.status).toBe('arrived');
    expect(currentBooking.queued).toBe(true);

    // Server confirms arrived
    onFirestoreEvents([{ status: 'arrived' }]);
    expect(currentBooking.status).toBe('arrived');
    expect(currentBooking.queued).toBe(false);

    // 4. User starts job with OTP
    pendingTarget = 'in_progress';
    currentBooking = { ...currentBooking, status: 'in_progress', queued: true };

    // Stale snapshot
    onFirestoreEvents([{ status: 'arrived' }]);
    expect(currentBooking.status).toBe('in_progress');
    expect(currentBooking.queued).toBe(true);

    // Server confirms
    onFirestoreEvents([{ status: 'in_progress' }]);
    expect(currentBooking.status).toBe('in_progress');
    expect(currentBooking.queued).toBe(false);

    // 5. User completes job
    pendingTarget = 'completed';
    currentBooking = { ...currentBooking, status: 'completed', queued: true };

    // Stale in_progress arrives
    onFirestoreEvents([{ status: 'in_progress' }]);
    expect(currentBooking.status).toBe('completed');
    expect(currentBooking.queued).toBe(true);

    // Server confirms
    onFirestoreEvents([{ status: 'completed' }]);
    expect(currentBooking.status).toBe('completed');
    expect(currentBooking.queued).toBe(false);
  });
});
