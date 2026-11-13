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
import { STORAGE_KEYS } from '../../apps/provider/lib/storage';

const TIMESTAMP = '2026-11-02T08:00:00.000Z';

function statusEntry(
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
    occurred_at: TIMESTAMP,
    created_at: TIMESTAMP,
  };
}

function completeEntry(id: string, booking_id: string, photo?: Blob): OutboxEntry {
  return {
    id,
    kind: 'complete',
    booking_id,
    notes: 'Adversarial complete verification',
    photo,
    photo_name: photo ? 'proof.jpg' : undefined,
    occurred_at: TIMESTAMP,
    created_at: TIMESTAMP,
  };
}

describe('Challenger M1 Adversarial Suite: P0 Outbox Reliability & Atomic Event Reservation', () => {
  // =========================================================================
  // SECTION 1: Error Classification Boundaries (R1 / Feature 2)
  // =========================================================================
  describe('1. Error Classification Boundaries', () => {
    it('classifies 2xx success as applied and duplicate body as duplicate', () => {
      expect(classifyReply({ status: 200, ok: true, body: { id: 'job-1', status: 'arrived' } })).toBe('applied');
      expect(classifyReply({ status: 201, ok: true })).toBe('applied');
      expect(classifyReply({ status: 204, ok: true })).toBe('applied');
      expect(
        classifyReply({ status: 200, ok: true, body: { id: 'job-1', status: 'arrived', duplicate: true } }),
      ).toBe('duplicate');
    });

    it('classifies retryable errors (408, 429, 5xx) with backoff and preserves retryAfterMs', () => {
      expect(classifyReply({ status: 408, ok: false })).toEqual({
        kind: 'retry',
        error: 'http_408',
        retryAfterMs: undefined,
      });

      expect(classifyReply({ status: 429, ok: false, retryAfterMs: 8000, body: { error: 'rate_limited' } })).toEqual({
        kind: 'retry',
        error: 'rate_limited',
        retryAfterMs: 8000,
      });

      for (const code of [500, 502, 503, 504]) {
        expect(classifyReply({ status: code, ok: false, body: { error: 'gateway_down' } })).toEqual({
          kind: 'retry',
          error: 'gateway_down',
          retryAfterMs: undefined,
        });
      }
    });

    it('classifies 401 as authRequired and never as needs_attention or retry', () => {
      const res = classifyReply({ status: 401, ok: false, body: { error: 'jwt_expired' } });
      expect(res).toEqual({ kind: 'auth' });
    });

    it('classifies 400 invalid_status_transition as applied IF server is at or past target', () => {
      // Server is at 'in_progress', target was 'on_the_way'
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: 'in_progress',
          targetStatus: 'on_the_way',
          body: { error: 'invalid_status_transition' },
        }),
      ).toBe('applied');

      // Server is at 'arrived', target was 'arrived'
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: 'arrived',
          targetStatus: 'arrived',
          body: { error: 'invalid_status_transition' },
        }),
      ).toBe('applied');

      // Server is at 'completed', target was 'cancelled'
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: 'completed',
          targetStatus: 'cancelled',
          body: { error: 'invalid_status_transition' },
        }),
      ).toBe('applied');
    });

    it('classifies 400 invalid_status_transition as needs_attention IF server is NOT at or past target', () => {
      // Server is still at 'assigned', target was 'arrived'
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: 'assigned',
          targetStatus: 'arrived',
          body: { error: 'invalid_status_transition' },
        }),
      ).toEqual({
        kind: 'needs_attention',
        error: 'invalid_status_transition',
      });

      // Missing serverStatus or targetStatus falls back to needs_attention
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: null,
          targetStatus: 'arrived',
          body: { error: 'invalid_status_transition' },
        }),
      ).toEqual({
        kind: 'needs_attention',
        error: 'invalid_status_transition',
      });
    });

    it('classifies 400 invalid_start_code as needs_attention regardless of server status', () => {
      expect(
        classifyReply({
          status: 400,
          ok: false,
          serverStatus: 'arrived',
          targetStatus: 'in_progress',
          body: { error: 'invalid_start_code' },
        }),
      ).toEqual({
        kind: 'needs_attention',
        error: 'invalid_start_code',
      });
    });

    it('classifies other 4xx errors as needs_attention (terminal failure)', () => {
      expect(classifyReply({ status: 403, ok: false, body: { error: 'forbidden' } })).toEqual({
        kind: 'needs_attention',
        error: 'forbidden',
      });
      expect(classifyReply({ status: 404, ok: false, body: { error: 'booking_not_found' } })).toEqual({
        kind: 'needs_attention',
        error: 'booking_not_found',
      });
      expect(classifyReply({ status: 422, ok: false, body: { error: 'validation_error' } })).toEqual({
        kind: 'needs_attention',
        error: 'validation_error',
      });
    });
  });

  // =========================================================================
  // SECTION 2: Outbox Replay Semantics under Stress (R1 / Features 1, 2, 3, 5)
  // =========================================================================
  describe('2. Replay Semantics: 401 Pauses, Start Code Quarantine, and Rollbacks', () => {
    it('halts the ENTIRE queue across all bookings on 401 without deleting any entries', async () => {
      const box = createOutbox(
        memoryStore([
          statusEntry('a1', 'booking-A', 'on_the_way'),
          statusEntry('b1', 'booking-B', 'on_the_way'),
          statusEntry('c1', 'booking-C', 'on_the_way'),
        ]),
      );

      const sentIds: string[] = [];
      const report = await box.replay(async (entry) => {
        sentIds.push(entry.id);
        if (entry.id === 'a1') {
          return { kind: 'auth' };
        }
        return 'applied';
      });

      // Verification: halted on a1, b1 and c1 were NOT sent
      expect(sentIds).toEqual(['a1']);
      expect(report.authRequired).toBe(true);
      expect(report.halted).toBe(true);
      expect(report.applied).toEqual([]);

      // Zero entries deleted! All 3 remain in queue
      const remaining = await box.list();
      expect(remaining.map((m) => m.id)).toEqual(['a1', 'b1', 'c1']);
    });

    it('quarantines dead letter on invalid_start_code: holds chained entries for that booking, but processes other bookings', async () => {
      const box = createOutbox(
        memoryStore([
          statusEntry('a1', 'booking-A', 'in_progress', '0000'), // bad code
          completeEntry('a2', 'booking-A'),                      // chained completion
          statusEntry('b1', 'booking-B', 'arrived'),             // independent booking
        ]),
      );

      const sentIds: string[] = [];
      const report = await box.replay(async (entry) => {
        sentIds.push(entry.id);
        if (entry.id === 'a1') {
          return { kind: 'needs_attention', error: 'invalid_start_code' };
        }
        return 'applied';
      });

      // Verification: a1 failed, a2 was held, b1 was executed and applied!
      expect(sentIds).toEqual(['a1', 'b1']);
      expect(report.applied).toEqual(['booking-B']);
      expect(report.needsAttention).toEqual([
        { booking_id: 'booking-A', entry_id: 'a1', error: 'invalid_start_code' },
      ]);

      // Active queue contains ONLY a2 (held). a1 moved to dead letter store. b1 removed.
      const active = await box.list();
      expect(active.map((m) => m.id)).toEqual(['a2']);

      const dead = await box.listDead();
      expect(dead.map((m) => m.id)).toEqual(['a1']);
      expect(dead[0].last_error).toBe('invalid_start_code');

      // Second replay pass: a2 MUST STILL BE HELD because booking-A has an unresolved dead letter
      const sentPass2: string[] = [];
      const reportPass2 = await box.replay(async (entry) => {
        sentPass2.push(entry.id);
        return 'applied';
      });

      expect(sentPass2).toEqual([]); // a2 held!
      expect(reportPass2.applied).toEqual([]);
      expect(await box.list()).toHaveLength(1);
    });

    it('rolls back partial writes when IndexedDB quota is exhausted during enqueue', async () => {
      const recordedKeys = new Set<string>();
      const customStore: OutboxStore = {
        async get<T>() {
          return undefined;
        },
        async set(key: string) {
          recordedKeys.add(key);
          if (key === 'outbox:index') {
            // Simulate quota failure when updating the index
            throw new Error('QuotaExceededError: Storage quota exceeded');
          }
        },
        async del(key: string) {
          recordedKeys.delete(key);
        },
      };

      const box = createOutbox(customStore);
      const photo = new Blob(['sample-photo-data'], { type: 'image/jpeg' });
      const entry = completeEntry('ev-quota-1', 'booking-quota', photo);

      await expect(box.enqueue(entry)).rejects.toThrow(OutboxUnavailableError);

      // Verify rollback: partial entry and photo keys were cleaned up
      expect(recordedKeys.has('outbox:entry:ev-quota-1')).toBe(false);
      expect(recordedKeys.has('outbox:photo:ev-quota-1')).toBe(false);
    });

    it('enforces jittered exponential backoff bounds and minimum floor', () => {
      // Attempts 1 -> base 5s (+/- 20% -> 4s to 6s)
      const delay1 = backoffDelay(1, () => 0.5); // jitter = 0
      expect(delay1).toBe(5000);

      const delay1Min = backoffDelay(1, () => 0.0); // jitter = -20%
      expect(delay1Min).toBe(4000);

      const delay1Max = backoffDelay(1, () => 1.0); // jitter = +20%
      expect(delay1Max).toBe(6000);

      // Attempts 2 -> base 10s (+/- 20% -> 8s to 12s)
      expect(backoffDelay(2, () => 0.5)).toBe(10000);

      // Attempts 10 -> capped at 5 minutes (300,000ms +/- 20%)
      expect(backoffDelay(10, () => 0.5)).toBe(300000);
      expect(backoffDelay(10, () => 1.0)).toBe(360000);

      // Minimum floor never goes below 1000ms
      expect(backoffDelay(0, () => 0.0)).toBeGreaterThanOrEqual(1000);
    });
  });

  // =========================================================================
  // SECTION 3: Key Compatibility & Normalization (R1 / Feature 5)
  // =========================================================================
  describe('3. Key Compatibility (Legacy outbox:<id> vs Prefixed outbox:entry:<id>)', () => {
    it('normalizes keys via STORAGE_KEYS.outboxEntry', () => {
      expect(STORAGE_KEYS.outboxEntry('12345')).toBe('outbox:entry:12345');
      expect(STORAGE_KEYS.outboxEntry('outbox:12345')).toBe('outbox:12345');
      expect(STORAGE_KEYS.outboxEntry('outbox:entry:12345')).toBe('outbox:entry:12345');
    });

    it('transparently loads, replays, and cleans up legacy outbox:<id> entries', async () => {
      const rawMap = new Map<string, unknown>();
      const legacyId = 'legacy-uuid-999';

      // Pre-populate index pointing to legacy ID
      rawMap.set('outbox:index', [
        {
          id: legacyId,
          booking_id: 'booking-legacy',
          kind: 'status',
          status: 'on_the_way',
          created_at: TIMESTAMP,
          attempts: 0,
          next_attempt_at: null,
          last_error: null,
        },
      ]);
      // Store payload under legacy key 'outbox:<id>' (without 'entry:')
      rawMap.set(`outbox:${legacyId}`, {
        id: legacyId,
        kind: 'status',
        booking_id: 'booking-legacy',
        status: 'on_the_way',
        occurred_at: TIMESTAMP,
        created_at: TIMESTAMP,
      });

      const adapterStore: OutboxStore = {
        async get<T>(k: string) {
          return rawMap.get(k) as T | undefined;
        },
        async set(k: string, v: unknown) {
          rawMap.set(k, v);
        },
        async del(k: string) {
          rawMap.delete(k);
        },
      };

      const box = createOutbox(adapterStore);

      // 1. Verify get() finds legacy key
      const fetched = await box.get(legacyId);
      expect(fetched).not.toBeNull();
      expect(fetched?.id).toBe(legacyId);
      expect(fetched?.status).toBe('on_the_way');

      // 2. Replay entry
      const report = await box.replay(async (entry) => {
        expect(entry.id).toBe(legacyId);
        return 'applied';
      });

      expect(report.applied).toEqual(['booking-legacy']);

      // 3. Verify clean eviction: both outbox:legacy-uuid-999 and outbox:entry:legacy-uuid-999 are deleted
      expect(rawMap.has(`outbox:${legacyId}`)).toBe(false);
      expect(rawMap.has(`outbox:entry:${legacyId}`)).toBe(false);
      expect(await box.list()).toHaveLength(0);
    });
  });

  // =========================================================================
  // SECTION 4: Realtime Status Merge & Optimistic Suppression (R1 / Feature 6)
  // =========================================================================
  describe('4. Realtime Status Race Suppression', () => {
    // Pure replica of the listener logic in job-detail-client.tsx:453-468
    function processRealtimeUpdate(
      currentBooking: { status: string; queued: boolean; [key: string]: unknown },
      pendingTarget: string | null,
      serverUpdate: { status: string; [key: string]: unknown },
    ): { nextBooking: typeof currentBooking; nextTarget: string | null } {
      if (!serverUpdate || typeof serverUpdate.status !== 'string') {
        return { nextBooking: currentBooking, nextTarget: pendingTarget };
      }

      if (pendingTarget && !isAtOrPastStatus(serverUpdate.status, pendingTarget)) {
        // Discard older incoming status from slow replication: retain local optimistic status and queued badge
        return {
          nextBooking: { ...currentBooking, ...serverUpdate, status: currentBooking.status, queued: true },
          nextTarget: pendingTarget,
        };
      }

      // Server caught up or passed local target: clear target and mark unqueued
      return {
        nextBooking: { ...currentBooking, ...serverUpdate, queued: false },
        nextTarget: null,
      };
    }

    it('suppresses stale server status and retains optimistic status with queued=true badge', () => {
      // Provider swiped arrived optimistically
      const localState = { id: 'booking-1', status: 'arrived', queued: true, notes: 'initial' };
      const pendingTarget = 'arrived';

      // Server event arrives with stale status 'assigned'
      const { nextBooking: step1, nextTarget: target1 } = processRealtimeUpdate(
        localState,
        pendingTarget,
        { status: 'assigned', notes: 'updated-by-dispatcher' },
      );

      expect(step1.status).toBe('arrived'); // optimistic status preserved!
      expect(step1.queued).toBe(true);      // badge preserved!
      expect(step1.notes).toBe('updated-by-dispatcher'); // other server metadata merged!
      expect(target1).toBe('arrived');

      // Server event arrives with stale status 'on_the_way'
      const { nextBooking: step2, nextTarget: target2 } = processRealtimeUpdate(
        step1,
        target1,
        { status: 'on_the_way' },
      );

      expect(step2.status).toBe('arrived'); // still preserved!
      expect(step2.queued).toBe(true);
      expect(target2).toBe('arrived');

      // Server finally catches up to 'arrived'
      const { nextBooking: step3, nextTarget: target3 } = processRealtimeUpdate(
        step2,
        target2,
        { status: 'arrived' },
      );

      expect(step3.status).toBe('arrived');
      expect(step3.queued).toBe(false); // queued badge cleared!
      expect(target3).toBeNull();       // pending target cleared!
    });

    it('clears target and accepts server status if server jumped past pending target', () => {
      const localState = { id: 'booking-1', status: 'arrived', queued: true };
      const pendingTarget = 'arrived';

      // Server jumped straight to in_progress
      const { nextBooking, nextTarget } = processRealtimeUpdate(
        localState,
        pendingTarget,
        { status: 'in_progress' },
      );

      expect(nextBooking.status).toBe('in_progress');
      expect(nextBooking.queued).toBe(false);
      expect(nextTarget).toBeNull();
    });
  });

  // =========================================================================
  // SECTION 5: Monotonic Status Ladder & Scope Isolation (R1 / Feature 4)
  // =========================================================================
  describe('5. Monotonic Status Ordering Invariant', () => {
    it('verifies linear status ranks: assigned < on_the_way < arrived < in_progress < completed', () => {
      expect(isAtOrPastStatus('assigned', 'assigned')).toBe(true);
      expect(isAtOrPastStatus('on_the_way', 'assigned')).toBe(true);
      expect(isAtOrPastStatus('arrived', 'on_the_way')).toBe(true);
      expect(isAtOrPastStatus('in_progress', 'arrived')).toBe(true);
      expect(isAtOrPastStatus('completed', 'in_progress')).toBe(true);
      expect(isAtOrPastStatus('completed', 'assigned')).toBe(true);

      // Inverted (older current status) must be false
      expect(isAtOrPastStatus('assigned', 'on_the_way')).toBe(false);
      expect(isAtOrPastStatus('on_the_way', 'arrived')).toBe(false);
      expect(isAtOrPastStatus('arrived', 'in_progress')).toBe(false);
      expect(isAtOrPastStatus('in_progress', 'completed')).toBe(false);
    });

    it('handles cancelled edge cases correctly', () => {
      // Completed bookings absorb cancellation replays
      expect(isAtOrPastStatus('completed', 'cancelled')).toBe(true);
      // Assigned or on_the_way do not absorb cancellation
      expect(isAtOrPastStatus('assigned', 'cancelled')).toBe(false);
      expect(isAtOrPastStatus('on_the_way', 'cancelled')).toBe(false);
    });
  });
});
