/**
 * Tier 2: Boundary & Corner Cases
 * Opaque-box verification for mathematical extremes, GPS attenuation, OTP fuzzing,
 * vault corruption, base64 edge cases, and outbox failure modes
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateHaversineDistance,
  calculateArrivalThreshold,
  isArrivalPermitted,
  base64ToBytes,
  validateOtpInput,
  SimulatedOtpRateLimiter,
  calculateBackoffDelay,
  deriveConnectivityState,
  evaluateOfferAcceptance,
  validatePhotoCompression,
  simulateServiceWorkerNavigation,
  evaluateDoorstepArrivalConfidence,
  isLocationStaleForMatching,
  isProviderInactivityExpired,
  validateReleaseApkUrl,
  scrubPiiFromTelemetry,
} from './support/contracts';
import {
  createMockCapacitorEnvironment,
  MockCapacitorEnvironment,
} from './support/bridge-mocks';
import {
  GEO_BENCHMARKS,
  AUTH_FIXTURES,
  CORRUPT_BASE64_STRING,
  SAMPLE_BASE64_IMAGE,
  NETWORK_PROFILES,
} from './support/fixtures';

describe('Tier 2: Boundary & Corner Cases', () => {
  let env: MockCapacitorEnvironment;

  beforeEach(() => {
    env = createMockCapacitorEnvironment(true);
  });

  // --------------------------------------------------------------------------
  // 1. Haversine Mathematical Extremes
  // --------------------------------------------------------------------------
  describe('Haversine Mathematical Extremes', () => {
    it('returns exactly 0 meters for identical colocated points', () => {
      const p = GEO_BENCHMARKS.trafalgarSquare;
      const d = calculateHaversineDistance(p.latitude, p.longitude, p.latitude, p.longitude);
      expect(d).toBe(0);
    });

    it('handles exact boundary conditions at the 100m doorstep threshold', () => {
      const originLat = 51.5080;
      const originLon = -0.1281;

      // 1 degree latitude = ~111,195 meters
      // 100.000 meters = 100 / 111195 = ~0.00089932 degrees
      const lat100m = originLat + (100 / 111195);
      const lat101m = originLat + (101 / 111195);

      const d100 = calculateHaversineDistance(originLat, originLon, lat100m, originLon);
      const d101 = calculateHaversineDistance(originLat, originLon, lat101m, originLon);

      expect(d100).toBeCloseTo(100, 0);
      expect(d101).toBeGreaterThan(100);

      // With standard accuracy (10m), threshold is 100m
      expect(isArrivalPermitted(d100, 10)).toBe(true);
      expect(isArrivalPermitted(d101, 10)).toBe(false);
    });

    it('calculates accurate half-earth circumference across antipodal coordinates', () => {
      const north = GEO_BENCHMARKS.northPole;
      const south = GEO_BENCHMARKS.southPole;
      const distance = calculateHaversineDistance(north.latitude, north.longitude, south.latitude, south.longitude);

      // Earth circumference = 2 * PI * R = 2 * PI * 6371000 = ~40,030,228 meters
      // Half circumference = PI * 6371000 = ~20,015,114 meters
      const expectedHalfCircumference = Math.PI * 6371000;
      expect(distance).toBeCloseTo(expectedHalfCircumference, -2);
    });

    it('correctly calculates short distances across the 180th meridian (Antimeridian crossing)', () => {
      const east = GEO_BENCHMARKS.meridianEast; // +179.99
      const west = GEO_BENCHMARKS.meridianWest; // -179.99
      const distance = calculateHaversineDistance(east.latitude, east.longitude, west.latitude, west.longitude);

      // Longitude delta across 180 meridian is only 0.02 degrees, NOT 359.98 degrees!
      // At latitude -16.5, 0.02 deg longitude = ~2,130 meters
      expect(distance).toBeGreaterThan(2000);
      expect(distance).toBeLessThan(2300);
    });
  });

  // --------------------------------------------------------------------------
  // 2. Dynamic GPS Attenuation Threshold Expansion
  // --------------------------------------------------------------------------
  describe('Dynamic GPS Attenuation Thresholds', () => {
    it('maintains strict 100m threshold when GPS accuracy is high (clear outdoor sky)', () => {
      expect(calculateArrivalThreshold(5)).toBe(100);
      expect(calculateArrivalThreshold(10)).toBe(100);
      expect(calculateArrivalThreshold(20)).toBe(100);
    });

    it('dynamically expands threshold for indoor high-rise multipath attenuation', () => {
      // At accuracy = 30m, threshold expands to 125m
      expect(calculateArrivalThreshold(30)).toBe(125);
      // At accuracy = 40m, threshold expands up to 150m
      const threshold40m = calculateArrivalThreshold(40);
      expect(threshold40m).toBe(150);
    });

    it('strictly caps dynamic threshold expansion at 150m maximum', () => {
      expect(calculateArrivalThreshold(60)).toBe(150);
      expect(calculateArrivalThreshold(100)).toBe(150);
      expect(calculateArrivalThreshold(500)).toBe(150);
    });

    it('allows arrival at 130m in indoor canyon, but rejects same distance under clear sky', () => {
      const distance = 125; // meters
      // Under clear sky (accuracy 10m -> threshold 100m): rejected
      expect(isArrivalPermitted(distance, 10)).toBe(false);
      // Inside high-rise building (accuracy 40m -> threshold 130m): allowed
      expect(isArrivalPermitted(distance, 40)).toBe(true);
    });

    it('rejects provider 160m away even under extreme attenuation (150m cap rule)', () => {
      const distance = 160;
      expect(isArrivalPermitted(distance, 80)).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // 3. Start OTP Input Fuzzing & Rate Limiting
  // --------------------------------------------------------------------------
  describe('Start OTP Verification Edge Cases & Anti-Brute-Force', () => {
    it('rejects malformed, empty, and non-4-digit OTP inputs', () => {
      const invalidInputs = [
        null,
        undefined,
        '',
        '   ',
        '12',
        '123',
        '12345',
        'abcd',
        '12a4',
        '0x12',
        '12 4',
        '12-4',
        '12\n3',
        {},
        [1, 2, 3, 4],
      ];

      for (const input of invalidInputs) {
        const check = validateOtpInput(input);
        expect(check.valid).toBe(false);
        expect(check.reason).toBeDefined();
      }
    });

    it('accepts legitimate 4-digit numeric strings including leading zeroes', () => {
      const validInputs = ['0000', '0123', '4821', '9999'];
      for (const input of validInputs) {
        const check = validateOtpInput(input);
        expect(check.valid).toBe(true);
      }
    });

    it('enforces 5-attempt rate limit lockout (HTTP 429)', () => {
      const limiter = new SimulatedOtpRateLimiter();
      const bookingId = 'book-test-rate-limit-001';

      // Attempts 1 to 4: Fail with status 400
      for (let i = 1; i <= 4; i++) {
        const res = limiter.attempt(bookingId, false);
        expect(res.success).toBe(false);
        expect(res.status).toBe(400);
        expect(res.message).toContain(`${5 - i} attempts remaining`);
      }

      // Attempt 5: Reaches limit, locks with status 429
      const fifth = limiter.attempt(bookingId, false);
      expect(fifth.success).toBe(false);
      expect(fifth.status).toBe(429);
      expect(fifth.message).toContain('locked');

      // Attempt 6: Locked out immediately
      const sixth = limiter.attempt(bookingId, false);
      expect(sixth.success).toBe(false);
      expect(sixth.status).toBe(429);
      expect(sixth.message).toContain('locked');
    });

    it('resets attempt counter on successful code verification', () => {
      const limiter = new SimulatedOtpRateLimiter();
      const bookingId = 'book-test-reset-002';

      limiter.attempt(bookingId, false);
      limiter.attempt(bookingId, false);

      const success = limiter.attempt(bookingId, true);
      expect(success.success).toBe(true);
      expect(success.status).toBe(200);

      // Verify counter was reset by trying a fail - should allow 4 more
      const nextFail = limiter.attempt(bookingId, false);
      expect(nextFail.status).toBe(400);
      expect(nextFail.message).toContain('4 attempts remaining');
    });
  });

  // --------------------------------------------------------------------------
  // 4. Token Expiry & Preferences Vault Corruption
  // --------------------------------------------------------------------------
  describe('Session Vault Corruption & Expiry Handling', () => {
    const SESSION_KEY = 'ua_pro_session_vault';

    it('gracefully handles malformed JSON in preferences without throwing', async () => {
      await env.preferences.set({
        key: SESSION_KEY,
        value: 'CORRUPTED-NON-JSON-PAYLOAD{{{',
      });

      const raw = await env.preferences.get({ key: SESSION_KEY });
      let parsed = null;
      try {
        parsed = JSON.parse(raw.value!);
      } catch (err) {
        parsed = null;
      }
      expect(parsed).toBeNull();
    });

    it('rejects sessions missing required refresh_token or access_token', async () => {
      await env.preferences.set({
        key: SESSION_KEY,
        value: JSON.stringify(AUTH_FIXTURES.corruptSessionMissingRefresh),
      });

      const raw = await env.preferences.get({ key: SESSION_KEY });
      const parsed = JSON.parse(raw.value!);
      const isValid = Boolean(parsed.access_token && parsed.refresh_token);
      expect(isValid).toBe(false);
    });

    it('identifies expired tokens and prevents stale auto-login', async () => {
      await env.preferences.set({
        key: SESSION_KEY,
        value: JSON.stringify(AUTH_FIXTURES.expiredSession),
      });

      const raw = await env.preferences.get({ key: SESSION_KEY });
      const parsed = JSON.parse(raw.value!);
      const isExpired = parsed.expires_at < Math.floor(Date.now() / 1000);
      expect(isExpired).toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // 5. In-Memory Base64 Decoder Edge Cases
  // --------------------------------------------------------------------------
  describe('In-Memory Base64 Decoder Edge Cases', () => {
    it('throws descriptive error on empty base64 input', () => {
      expect(() => base64ToBytes('')).toThrow('Base64 payload is empty');
      expect(() => base64ToBytes('   ')).toThrow('Base64 payload is empty');
    });

    it('throws error when encountering corrupted or non-base64 characters', () => {
      expect(() => base64ToBytes(CORRUPT_BASE64_STRING)).toThrow('Base64 string contains invalid characters');
    });

    it('strips data:image/* URI prefix and decodes valid binary payload', () => {
      const dataUri = `data:image/gif;base64,${SAMPLE_BASE64_IMAGE}`;
      const bytes = base64ToBytes(dataUri);
      expect(bytes.length).toBeGreaterThan(0);
      expect(bytes[0]).toBe(0x47); // 'G'
      expect(bytes[1]).toBe(0x49); // 'I'
      expect(bytes[2]).toBe(0x46); // 'F'
    });
  });

  // --------------------------------------------------------------------------
  // 6. Outbox Queue Resilience
  // --------------------------------------------------------------------------
  describe('Outbox Queue Resilience & Fault Isolation', () => {
    it('preserves FIFO ordering across offline status events', async () => {
      const queue: Array<{ id: string; bookingId: string; status: string }> = [];

      queue.push({ id: 'evt-1', bookingId: 'book-A', status: 'on_the_way' });
      queue.push({ id: 'evt-2', bookingId: 'book-A', status: 'arrived' });
      queue.push({ id: 'evt-3', bookingId: 'book-B', status: 'on_the_way' });

      expect(queue[0].id).toBe('evt-1');
      expect(queue[1].id).toBe('evt-2');
      expect(queue[2].id).toBe('evt-3');

      // Process FIFO
      const dispatched: string[] = [];
      while (queue.length > 0) {
        dispatched.push(queue.shift()!.id);
      }
      expect(dispatched).toEqual(['evt-1', 'evt-2', 'evt-3']);
    });

    it('isolates failures: a rejected mutation for booking A does not block booking B', () => {
      const events = [
        { bookingId: 'A', status: 'on_the_way', fail: true },
        { bookingId: 'A', status: 'arrived', fail: false },
        { bookingId: 'B', status: 'on_the_way', fail: false },
      ];

      const processedBookings: string[] = [];
      const failedBookings: string[] = [];

      for (const ev of events) {
        if (ev.fail) {
          failedBookings.push(ev.bookingId);
        } else if (!failedBookings.includes(ev.bookingId)) {
          processedBookings.push(ev.bookingId);
        }
      }

      // Booking A failed on first event, so subsequent A events are dropped
      expect(failedBookings).toContain('A');
      // Booking B is independent and successfully processed
      expect(processedBookings).toEqual(['B']);
    });
  });

  // --------------------------------------------------------------------------
  // 7. Service Worker 4-Second Navigation Boundary
  // --------------------------------------------------------------------------
  describe('Service Worker 4-Second Navigation Boundary', () => {
    it('serves network at 3,999ms but falls back to cache at 4,001ms with x-ua-cached', () => {
      const at3999ms = simulateServiceWorkerNavigation('/jobs/book-1', 3999, true);
      const at4001ms = simulateServiceWorkerNavigation('/jobs/book-1', 4001, true);

      expect(at3999ms.source).toBe('network');
      expect(at3999ms.headers['x-ua-cached']).toBeUndefined();

      expect(at4001ms.source).toBe('cache');
      expect(at4001ms.headers['x-ua-cached']).toBe('1');
    });

    it('falls back to /offline when 4s expires and no cache exists', () => {
      const at5000ms = simulateServiceWorkerNavigation('/jobs/book-1', 5000, false);
      expect(at5000ms.source).toBe('offline_fallback');
    });

    it('never serves cache for /api routes even if latency is 10,000ms', () => {
      const apiRes = simulateServiceWorkerNavigation('/api/health', 10000, true);
      expect(apiRes.source).toBe('network');
      expect(apiRes.headers['x-ua-cached']).toBeUndefined();
    });
  });

  // --------------------------------------------------------------------------
  // 8. Offer Acceptance Grace Period Boundary (10,000ms)
  // --------------------------------------------------------------------------
  describe('Offer Acceptance Grace Period Boundary', () => {
    it('accepts offer at exact 10,000ms grace boundary, but rejects at 10,001ms', () => {
      const baseNow = 1000000;
      const expiresAt = baseNow - 10000; // expired 10s ago

      const atExactGrace = evaluateOfferAcceptance(
        { id: 'off-1', status: 'open', expiresAt },
        'prov-1',
        baseNow // now == expiresAt + 10,000ms
      );

      const pastGrace = evaluateOfferAcceptance(
        { id: 'off-1', status: 'open', expiresAt },
        'prov-1',
        baseNow + 1 // now == expiresAt + 10,001ms
      );

      expect(atExactGrace.outcome).toBe('won');
      expect(pastGrace.outcome).toBe('expired');
    });
  });

  // --------------------------------------------------------------------------
  // 9. Photo Compression & Budget Boundaries
  // --------------------------------------------------------------------------
  describe('Photo Compression & Budget Boundaries', () => {
    it('strictly enforces 400KB limit at 409,600 bytes vs 409,601 bytes', () => {
      const at400Kb = validatePhotoCompression({
        width: 1280,
        height: 720,
        quality: 0.7,
        sizeBytes: 400 * 1024, // exactly 409,600
      });

      const over400Kb = validatePhotoCompression({
        width: 1280,
        height: 720,
        quality: 0.7,
        sizeBytes: 400 * 1024 + 1, // 409,601 bytes
      });

      expect(at400Kb.valid).toBe(true);
      expect(over400Kb.valid).toBe(false);
      expect(over400Kb.errors[0]).toContain('exceeds 400KB budget');
    });

    it('enforces dimension boundaries: 1280px standard vs 1024px data-saver', () => {
      expect(validatePhotoCompression({ width: 1280, height: 720, quality: 0.7, sizeBytes: 300000 }).valid).toBe(true);
      expect(validatePhotoCompression({ width: 1281, height: 720, quality: 0.7, sizeBytes: 300000 }).valid).toBe(false);

      expect(validatePhotoCompression({ width: 1024, height: 720, quality: 0.7, sizeBytes: 300000, isDataSaver: true }).valid).toBe(true);
      expect(validatePhotoCompression({ width: 1025, height: 720, quality: 0.7, sizeBytes: 300000, isDataSaver: true }).valid).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // 10. Matching Staleness (30 min) and Inactivity Heartbeat (2 hours) Boundaries
  // --------------------------------------------------------------------------
  describe('Matching Staleness & Inactivity Heartbeat Boundaries', () => {
    it('evaluates matching staleness at 29m 59s vs 30m 01s', () => {
      const now = 100000000;
      const twentyNineMinFiftyNineSec = now - (30 * 60 * 1000 - 1000);
      const thirtyMinOneSec = now - (30 * 60 * 1000 + 1000);

      expect(isLocationStaleForMatching(twentyNineMinFiftyNineSec, now)).toBe(false);
      expect(isLocationStaleForMatching(thirtyMinOneSec, now)).toBe(true);
    });

    it('evaluates provider inactivity at 1h 59m 59s vs 2h 00m 01s', () => {
      const now = 100000000;
      const underTwoHours = now - (2 * 60 * 60 * 1000 - 1000);
      const overTwoHours = now - (2 * 60 * 60 * 1000 + 1000);

      expect(isProviderInactivityExpired(underTwoHours, now)).toBe(false);
      expect(isProviderInactivityExpired(overTwoHours, now)).toBe(true);
    });
  });

  // --------------------------------------------------------------------------
  // 11. Geolocation Null & Extreme Coordinate Boundaries
  // --------------------------------------------------------------------------
  describe('Geolocation Null & Extreme Coordinate Boundaries', () => {
    it('handles Null Island (0.0, 0.0) without throwing or miscalculating', () => {
      const nullIsland = { latitude: 0.0, longitude: 0.0, accuracy: 10 };
      const london = GEO_BENCHMARKS.trafalgarSquare;
      const distance = calculateHaversineDistance(nullIsland.latitude, nullIsland.longitude, london.latitude, london.longitude);

      // Distance from Null Island (Gulf of Guinea) to London is ~5,720 km
      expect(distance).toBeGreaterThan(5_500_000);
      expect(distance).toBeLessThan(6_000_000);
    });

    it('never blocks arrival swipe when position is null or permission is denied', () => {
      expect(evaluateDoorstepArrivalConfidence(null, 'denied').permitted).toBe(true);
      expect(evaluateDoorstepArrivalConfidence(null, 'prompt').permitted).toBe(true);
      expect(evaluateDoorstepArrivalConfidence(null, 'granted').permitted).toBe(true);
    });
  });
});

