/**
 * Authoritative Test Fixtures for Urban Assist Pro Capacitor Android APK E2E Tests
 * Derived from PROJECT.md, ORIGINAL_REQUEST.md, and docs/plans/provider-android-apk-capacitor-engineering-plan.md
 */

export interface GeoPoint {
  name: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export const GEO_BENCHMARKS = {
  // Baseline Reference: Trafalgar Square, London
  trafalgarSquare: {
    name: 'Trafalgar Square, London',
    latitude: 51.5080,
    longitude: -0.1281,
    accuracy: 8,
  },
  // 50m north: well inside standard 100m geofence
  point50m: {
    name: '50m North of Trafalgar Square',
    latitude: 51.50845,
    longitude: -0.1281,
    accuracy: 10,
  },
  // 95m north: near the 100m boundary, inside geofence
  point95m: {
    name: '95m North of Trafalgar Square',
    latitude: 51.508855,
    longitude: -0.1281,
    accuracy: 12,
  },
  // 105m north: outside standard 100m geofence
  point105m: {
    name: '105m North of Trafalgar Square',
    latitude: 51.508945,
    longitude: -0.1281,
    accuracy: 10,
  },
  // 135m north: outside 100m, but inside expanded 150m indoor attenuation threshold
  point135m: {
    name: '135m North (Indoor Attenuation Candidate)',
    latitude: 51.509214,
    longitude: -0.1281,
    accuracy: 42,
  },
  // 180m north: outside both 100m and 150m thresholds
  point180m: {
    name: '180m North of Trafalgar Square',
    latitude: 51.50962,
    longitude: -0.1281,
    accuracy: 40,
  },
  // Antipodal coordinates (North Pole to South Pole)
  northPole: {
    name: 'North Pole',
    latitude: 90.0,
    longitude: 0.0,
  },
  southPole: {
    name: 'South Pole',
    latitude: -90.0,
    longitude: 0.0,
  },
  // 180th Meridian crossing
  meridianEast: {
    name: 'Meridian East (Fiji area)',
    latitude: -16.5,
    longitude: 179.99,
  },
  meridianWest: {
    name: 'Meridian West (Fiji area)',
    latitude: -16.5,
    longitude: -179.99,
  },
};

export const AUTH_FIXTURES = {
  validSession: {
    access_token: 'ua-jwt-access-token-99887766554433221100',
    refresh_token: 'ua-jwt-refresh-token-11223344556677889900',
    expires_at: Math.floor(Date.now() / 1000) + 3600, // Valid for 1 hour
    user: {
      id: 'prov-user-uuid-9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
      email: 'alex.technician@urbanassist.co.uk',
      role: 'provider',
    },
  },
  expiredSession: {
    access_token: 'ua-jwt-expired-token-00000000000000000000',
    refresh_token: 'ua-jwt-expired-refresh-00000000000000000',
    expires_at: Math.floor(Date.now() / 1000) - 1800, // Expired 30 mins ago
    user: {
      id: 'prov-user-uuid-9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
      email: 'alex.technician@urbanassist.co.uk',
      role: 'provider',
    },
  },
  corruptSessionMissingRefresh: {
    access_token: 'ua-jwt-token-without-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: 'prov-user-uuid-9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    },
  },
};

export const PUSH_FIXTURES = {
  leadBroadcastNotification: {
    id: 'fcm-msg-lead-001',
    title: 'High-Priority Lead Alert: Boiler Repair',
    body: 'Urgent boiler repair requested in Westminster (SW1A). Tap to review offer.',
    data: {
      type: 'LEAD_BROADCAST',
      offer_id: 'off-boiler-london-7761',
      category: 'heating_cooling',
      payout_gbp: '145.00',
      expires_at: Date.now() + 60_000,
    },
  },
  jobActionNotification: {
    id: 'fcm-msg-job-002',
    title: 'Customer Message',
    body: 'Customer added gate entry code: #4491',
    data: {
      type: 'JOB_UPDATE',
      booking_id: 'book-elec-camden-5521',
    },
  },
};

export const FSM_STAGES = [
  'REQUESTED',
  'ACCEPTED',
  'ON_THE_WAY',
  'ARRIVED',
  'IN_PROGRESS',
  'COMPLETED',
] as const;

export type FsmStage = typeof FSM_STAGES[number];

export const VALID_FSM_TRANSITIONS: Record<FsmStage, FsmStage[]> = {
  REQUESTED: ['ACCEPTED'],
  ACCEPTED: ['ON_THE_WAY'],
  ON_THE_WAY: ['ARRIVED'],
  ARRIVED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
};

// 1x1 transparent GIF base64 string
export const SAMPLE_BASE64_IMAGE =
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// Corrupt base64 string with invalid characters
export const CORRUPT_BASE64_STRING =
  'R0lGODlhAQABAIAAAAAAAP!!!INVALID-CHARACTERS-HERE###';

export const OUTBOX_EVENT_FIXTURES = {
  onTheWay: {
    client_event_id: 'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c8d',
    booking_id: 'book-elec-camden-5521',
    status: 'on_the_way',
    occurred_at: '2026-11-02T10:00:00.000Z',
    location: {
      lat: 51.5080,
      lng: -0.1281,
      accuracy: 10,
      confidence: 'high' as const,
      source: 'gps' as const,
    },
  },
  arrived: {
    client_event_id: 'b2c3d4e5-f6a1-4b2c-9d3e-4f5a6b7c8d9e',
    booking_id: 'book-elec-camden-5521',
    status: 'arrived',
    occurred_at: '2026-11-02T10:15:00.000Z',
    location: {
      lat: 51.5084,
      lng: -0.1281,
      accuracy: 14,
      confidence: 'high' as const,
      source: 'gps' as const,
    },
  },
  inProgress: {
    client_event_id: 'c3d4e5f6-a1b2-4c3d-8e4f-5a6b7c8d9e0f',
    booking_id: 'book-elec-camden-5521',
    status: 'in_progress',
    occurred_at: '2026-11-02T10:18:00.000Z',
    start_code: '4829',
  },
  completed: {
    client_event_id: 'd4e5f6a1-b2c3-4d4e-9f5a-6b7c8d9e0f1a',
    booking_id: 'book-elec-camden-5521',
    status: 'completed',
    occurred_at: '2026-11-02T11:00:00.000Z',
    notes: 'Replaced faulty circuit breaker in main distribution box.',
  },
  cashConfirm: {
    idempotency_key: 'e5f6a1b2-c3d4-4e5f-8a6b-7c8d9e0f1a2b',
    booking_id: 'book-elec-camden-5521',
    amount_pence: 8500,
    collected_at: '2026-11-02T11:05:00.000Z',
  },
};

export const NETWORK_PROFILES = {
  twoG: {
    name: '2G Cellular',
    downloadKbps: 250,
    uploadKbps: 250,
    latencyMs: 1500,
    downloadThroughputBytesPerSec: Math.floor((250 * 1024) / 8),
  },
  fourG: {
    name: 'Good 4G',
    downloadKbps: 15000,
    uploadKbps: 5000,
    latencyMs: 40,
    downloadThroughputBytesPerSec: Math.floor((15000 * 1024) / 8),
  },
  offline: {
    name: 'Offline Disconnected',
    downloadKbps: 0,
    uploadKbps: 0,
    latencyMs: 0,
    downloadThroughputBytesPerSec: 0,
  },
};

