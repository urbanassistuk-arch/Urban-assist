import { describe, expect, it, vi } from 'vitest';
import {
  AssignmentEngine,
  ManualAdminAssignmentStrategy,
  computeProviderScore,
  matchBadges,
  resolveAssignmentStrategy,
  withinRadius,
  type AssignmentCandidate,
} from './assignment-engine';

function candidate(overrides: Partial<AssignmentCandidate> = {}): AssignmentCandidate {
  return {
    provider_id: 'p1',
    full_name: 'Pro One',
    email: 'p1@example.com',
    rating: 4.0,
    completed_jobs: 10,
    cancellation_rate: 0,
    last_seen_at: null,
    earnings_pence: 0,
    is_available: true,
    ...overrides,
  };
}

describe('computeProviderScore', () => {
  it('sinks training-ineligible providers below everyone regardless of other signals', () => {
    const blocked = candidate({ training_eligible: false, rating: 5, is_preferred: true });
    const weak = candidate({ rating: 0, completed_jobs: 0, is_available: false });
    expect(computeProviderScore(blocked)).toBeLessThan(computeProviderScore(weak));
  });

  it('ranks the preferred provider above an otherwise identical one', () => {
    expect(computeProviderScore(candidate({ is_preferred: true }))).toBeGreaterThan(
      computeProviderScore(candidate()),
    );
  });

  it('penalises day workload so a free provider outranks a loaded twin', () => {
    expect(computeProviderScore(candidate({ jobs_today: 0 }))).toBeGreaterThan(
      computeProviderScore(candidate({ jobs_today: 4 })),
    );
  });

  it('caps the experience signal so job count cannot swamp rating', () => {
    const veteran = candidate({ completed_jobs: 5000, rating: 1 });
    const rated = candidate({ completed_jobs: 50, rating: 5 });
    expect(computeProviderScore(rated)).toBeGreaterThan(computeProviderScore(veteran));
  });

  it('ranks a nearer provider above a farther twin', () => {
    expect(computeProviderScore(candidate({ distance_km: 2 }))).toBeGreaterThan(
      computeProviderScore(candidate({ distance_km: 12 })),
    );
  });

  it('sinks a provider outside their travel radius below an in-range twin', () => {
    const inRange = candidate({ distance_km: 14, travel_radius_miles: 10 });
    const outOfRange = candidate({ distance_km: 17, travel_radius_miles: 10 });
    expect(computeProviderScore(inRange)).toBeGreaterThan(computeProviderScore(outOfRange));
  });

  it('prefers an exact SKU match over a category-only twin', () => {
    expect(computeProviderScore(candidate({ sku_match: true }))).toBeGreaterThan(
      computeProviderScore(candidate({ sku_match: false })),
    );
  });

  it('prefers a provider the customer has used before', () => {
    expect(computeProviderScore(candidate({ repeat_jobs: 2 }))).toBeGreaterThan(
      computeProviderScore(candidate({ repeat_jobs: 0 })),
    );
  });

  it('treats unknown distance as neutral: no bonus, no range penalty', () => {
    expect(computeProviderScore(candidate({ distance_km: null }))).toBe(
      computeProviderScore(candidate()),
    );
    expect(withinRadius(candidate({ distance_km: null }))).toBeNull();
  });
});

describe('matchBadges', () => {
  it('labels exact service, repeat customer and out-of-range', () => {
    expect(matchBadges(candidate())).toEqual([]);
    expect(
      matchBadges(candidate({ sku_match: true, repeat_jobs: 1, distance_km: 40, travel_radius_miles: 10 })),
    ).toEqual(['Exact service', 'Repeat customer', 'Out of range']);
    expect(matchBadges(candidate({ distance_km: 5, travel_radius_miles: 10 }))).toEqual([]);
  });
});

describe('resolveAssignmentStrategy', () => {
  it('defaults to manual admin and rejects the unconfigured ML stub', () => {
    expect(resolveAssignmentStrategy().code).toBe('manual_admin');
    expect(() => resolveAssignmentStrategy('ml_recommendation')).toThrow(
      'ml_recommendation_not_configured',
    );
  });
});

const assignRow = {
  booking_id: 'b1',
  customer_id: 'c1',
  provider_id: 'p1',
  previous_provider_id: null,
  status: 'assigned',
  action_type: 'ASSIGN_PROVIDER',
  strategy: 'manual_admin',
  otp_generated: true,
  firebase_outbox_id: 'outbox-1',
};

type RpcResult = { data: unknown; error: { message: string } | null };

function makeEngine({
  rpc = vi.fn(async (): Promise<RpcResult> => ({ data: assignRow, error: null })),
  syncStatus = vi.fn(async () => 'fb-event-1'),
  notify = vi.fn(async () => 2),
} = {}) {
  const engine = new AssignmentEngine(
    { rpc },
    { id: 'admin-1', roles: ['ops_admin'] },
    new ManualAdminAssignmentStrategy(),
    syncStatus,
    notify,
  );
  return { engine, rpc, syncStatus, notify };
}

describe('AssignmentEngine.assign', () => {
  it('calls admin_assign_booking with the actor and records the firebase sync', async () => {
    const { engine, rpc } = makeEngine();
    const result = await engine.assign({ bookingId: 'b1', providerId: 'p1', reason: 'why' });

    expect(rpc).toHaveBeenNthCalledWith(1, 'admin_assign_booking', {
      p_booking_id: 'b1',
      p_provider_id: 'p1',
      p_actor_user_id: 'admin-1',
      p_strategy: 'manual_admin',
      p_reason: 'why',
      p_generate_otp: true,
      p_ip_address: null,
      p_user_agent: null,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, 'record_booking_status_sync', {
      p_outbox_id: 'outbox-1',
      p_actor_user_id: 'admin-1',
      p_external_event_id: 'fb-event-1',
      p_error: null,
    });
    expect(result.firebase_status_event_id).toBe('fb-event-1');
    expect(result.provider_push_deliveries).toBe(2);
  });

  it('propagates a database rejection as an error', async () => {
    const { engine } = makeEngine({
      rpc: vi.fn(
        async (): Promise<RpcResult> => ({ data: null, error: { message: 'booking_not_assignable' } }),
      ),
    });
    await expect(engine.assign({ bookingId: 'b1', providerId: 'p1' })).rejects.toThrow(
      'booking_not_assignable',
    );
  });

  it('still resolves when firebase sync and push both fail, recording the sync error', async () => {
    const rpc = vi.fn(async (): Promise<RpcResult> => ({ data: assignRow, error: null }));
    const { engine } = makeEngine({
      rpc,
      syncStatus: vi.fn(async () => {
        throw new Error('firebase down');
      }),
      notify: vi.fn(async () => {
        throw new Error('push down');
      }),
    });
    const result = await engine.assign({ bookingId: 'b1', providerId: 'p1' });

    expect(result.firebase_status_event_id).toBeNull();
    expect(result.provider_push_deliveries).toBe(0);
    expect(rpc).toHaveBeenNthCalledWith(
      2,
      'record_booking_status_sync',
      expect.objectContaining({ p_error: 'firebase_status_sync_failed' }),
    );
  });
});
