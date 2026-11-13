import { describe, expect, it } from 'vitest';
import {
  backoffDelay,
  classifyReply,
  createOutbox,
  isAtOrPastStatus,
  memoryStore,
  type OutboxEntry,
  type SendResult,
} from '../../apps/provider/lib/outbox';
import { readFileSync } from 'node:fs';

const ISO = '2026-11-02T12:00:00.000Z';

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
    occurred_at: ISO,
    created_at: ISO,
  };
}

describe('Challenger Round 2: Adversarial Stress & Concurrency Suite', () => {
  describe('1. Outbox Deep FIFO and Requeue Concurrency', () => {
    it('preserves FIFO ordering when multiple bookings have multiple held events', async () => {
      const box = createOutbox(memoryStore());

      // Queue 3 events for BookingA (a1, a2, a3) and 2 for BookingB (b1, b2)
      await box.enqueue(makeStatus('a1', 'BookingA', 'in_progress', '0000'));
      await box.enqueue(makeStatus('b1', 'BookingB', 'on_the_way'));
      await box.enqueue(makeStatus('a2', 'BookingA', 'completed'));
      await box.enqueue(makeStatus('b2', 'BookingB', 'arrived'));
      await box.enqueue(makeStatus('a3', 'BookingA', 'completed'));

      // a1 fails with invalid_start_code; b1 and b2 succeed
      const r1 = await box.replay(async (e) => {
        if (e.id === 'a1') return { kind: 'needs_attention', error: 'invalid_start_code' };
        return 'applied';
      });

      expect(r1.applied).toEqual(['BookingB']);
      expect(r1.needsAttention).toHaveLength(1);
      expect(r1.needsAttention[0].entry_id).toBe('a1');

      // Live queue now contains [a2, a3]
      const live1 = await box.list();
      expect(live1.map((e) => e.id)).toEqual(['a2', 'a3']);

      // Dead queue contains [a1]
      const dead1 = await box.listDead('BookingA');
      expect(dead1).toHaveLength(1);
      expect(dead1[0].id).toBe('a1');

      // Enqueue a fourth event for BookingA while a1 is dead
      await box.enqueue(makeStatus('a4', 'BookingA', 'completed'));
      expect((await box.list()).map((e) => e.id)).toEqual(['a2', 'a3', 'a4']);

      // Requeue a1 with corrected code
      const requeued = await box.requeueDead('a1', { start_code: '1234' });
      expect(requeued).toBe(true);

      // Verify that in the live list, a1 is positioned at the head of BookingA (before a2, a3, a4)
      const liveAfter = await box.list();
      expect(liveAfter.map((e) => e.id)).toEqual(['a1', 'a2', 'a3', 'a4']);

      // Replay all: strictly sequential
      const executed: string[] = [];
      const r2 = await box.replay(async (e) => {
        executed.push(e.id);
        return 'applied';
      });

      expect(r2.applied).toEqual(['BookingA']);
      expect(executed).toEqual(['a1', 'a2', 'a3', 'a4']);
      expect(await box.list()).toHaveLength(0);
      expect(await box.listDead()).toHaveLength(0);
    });

    it('handles concurrent requeueDead and enqueue calls gracefully', async () => {
      const box = createOutbox(memoryStore());

      await box.enqueue(makeStatus('x1', 'BookingX', 'in_progress', '0000'));
      await box.replay(async () => ({ kind: 'needs_attention', error: 'invalid_start_code' }));

      // Concurrently run requeueDead and multiple enqueues
      const promises = [
        box.requeueDead('x1', { start_code: '9999' }),
        box.enqueue(makeStatus('x2', 'BookingX', 'completed')),
        box.enqueue(makeStatus('y1', 'BookingY', 'on_the_way')),
        box.enqueue(makeStatus('x3', 'BookingX', 'completed')),
      ];

      await Promise.all(promises);

      const items = await box.list();
      const xIds = items.filter((i) => i.booking_id === 'BookingX').map((i) => i.id);

      // Invariant: x1 MUST precede x2 and x3
      expect(xIds.indexOf('x1')).toBeLessThan(xIds.indexOf('x2'));
      expect(xIds.indexOf('x2')).toBeLessThan(xIds.indexOf('x3'));
    });

    it('requeueDead returns false when entry id does not exist in dead store', async () => {
      const box = createOutbox(memoryStore());
      const result = await box.requeueDead('non-existent-id');
      expect(result).toBe(false);
    });
  });

  describe('2. SQL Migration Static Analysis & Operator Verification', () => {
    const migrationSql = readFileSync(
      'supabase/migrations/20261102090000_provider_job_event_reservation.sql',
      'utf8',
    );

    it('declares v_allowed as jsonb, not text', () => {
      expect(migrationSql).toMatch(/v_allowed\s+jsonb\s*;/);
      expect(migrationSql).not.toMatch(/v_allowed\s+text\s*;/);
    });

    it('extracts target array as jsonb using -> (not ->>)', () => {
      expect(migrationSql).toMatch(/v_allowed\s*:=\s*v_transitions\s*->\s*v_booking\.status::text;/);
      expect(migrationSql).not.toMatch(/v_transitions\s*->>/);
    });

    it('uses the jsonb array membership operator ? to test p_status', () => {
      expect(migrationSql).toContain('v_allowed ? p_status');
      expect(migrationSql).not.toContain('string_to_array');
    });

    it('protects against null target status and null v_allowed with explicit checks', () => {
      expect(migrationSql).toMatch(/v_allowed is null/);
      expect(migrationSql).toMatch(/p_status is null/);
    });
  });

  describe('3. Firestore Realtime Status Stream Guard Logic', () => {
    it('guards optimistic status updates against stale, reversed, or delayed snapshots', () => {
      let bookingState = { status: 'on_the_way', queued: false };
      let pendingTarget: string | null = null;

      // Provider initiates swipe to arrived
      pendingTarget = 'arrived';
      bookingState = { status: 'arrived', queued: true };

      // Firestore callback logic matching job-detail-client.tsx lines 514-527
      function onEvents(events: Array<{ status: unknown }>) {
        const latest = events.at(-1);
        if (!latest || typeof latest.status !== 'string') return;
        const target = pendingTarget;
        if (target && !isAtOrPastStatus(latest.status, target)) {
          bookingState = { ...bookingState, queued: true };
          return;
        }
        pendingTarget = null;
        bookingState = { ...bookingState, status: latest.status, queued: false };
      }

      // 1. Stale event delivers 'assigned'
      onEvents([{ status: 'assigned' }]);
      expect(bookingState.status).toBe('arrived');
      expect(bookingState.queued).toBe(true);
      expect(pendingTarget).toBe('arrived');

      // 2. Stale event delivers 'on_the_way'
      onEvents([{ status: 'on_the_way' }]);
      expect(bookingState.status).toBe('arrived');
      expect(bookingState.queued).toBe(true);
      expect(pendingTarget).toBe('arrived');

      // 3. Corrupt/empty events do nothing
      onEvents([]);
      onEvents([{ status: null }]);
      onEvents([{ status: 123 }]);
      expect(bookingState.status).toBe('arrived');
      expect(bookingState.queued).toBe(true);

      // 4. Server catches up with 'arrived'
      onEvents([{ status: 'arrived' }]);
      expect(bookingState.status).toBe('arrived');
      expect(bookingState.queued).toBe(false);
      expect(pendingTarget).toBeNull();

      // 5. Normal forward progression
      onEvents([{ status: 'in_progress' }]);
      expect(bookingState.status).toBe('in_progress');
      expect(bookingState.queued).toBe(false);
    });
  });

  describe('4. Capacitor Sync Script Security & Options', () => {
    const syncScript = readFileSync('apps/provider/scripts/sync-android.mjs', 'utf8');

    it('passes command string directly to spawn without args array to prevent DEP0190', () => {
      expect(syncScript).toContain("spawn('npx cap sync android'");
      expect(syncScript).not.toMatch(/spawn\s*\(\s*['"]npx['"]\s*,\s*\[/);
    });
  });
});
