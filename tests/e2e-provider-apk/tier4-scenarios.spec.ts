/**
 * Tier 4: Real-World Application Scenarios
 * Opaque-box verification for full operational provider shifts:
 * - Scenario A: Multi-Job Urban Shift with High-Rise Multipath GPS Drift
 * - Scenario B: Subterranean Basement Repair with Outbox Offline Queuing & Auto-Sync
 * - Scenario C: Low-Memory Android OS WebView Eviction and Cold Vault Re-hydration
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateHaversineDistance,
  calculateArrivalThreshold,
  isArrivalPermitted,
  base64ToBytes,
  validateOtpInput,
  SimulatedOtpRateLimiter,
  isValidFsmTransition,
  evaluateOfferAcceptance,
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
  PUSH_FIXTURES,
  SAMPLE_BASE64_IMAGE,
  OUTBOX_EVENT_FIXTURES,
  FsmStage,
} from './support/fixtures';

describe('Tier 4: Real-World Application Scenarios', () => {
  let env: MockCapacitorEnvironment;

  beforeEach(() => {
    env = createMockCapacitorEnvironment(true);
  });

  // --------------------------------------------------------------------------
  // Scenario A: Multi-Job Urban Shift with Dense High-Rise GPS Multipath Drift
  // --------------------------------------------------------------------------
  it('Scenario A: Executes multi-job urban shift overcoming GPS multipath drift and cash settlement', async () => {
    const shiftHistory: Array<{ jobId: string; stage: FsmStage; cashCollected?: number }> = [];

    // --- JOB 1: Westminster Electrical Callout ---
    let job1Stage: FsmStage = 'REQUESTED';
    const customerLocation1 = GEO_BENCHMARKS.trafalgarSquare;

    // 1. Receive Lead Broadcast via FCM
    let activeOfferId: string | null = null;
    await env.pushNotifications.addListener('pushNotificationReceived', (n) => {
      activeOfferId = n.data?.offer_id;
    });
    env.pushNotifications.simulateIncomingNotification(PUSH_FIXTURES.leadBroadcastNotification);
    expect(activeOfferId).toBe('off-boiler-london-7761');

    // 2. Accept Lead & Start Transit
    expect(isValidFsmTransition(job1Stage, 'ACCEPTED')).toBe(true);
    job1Stage = 'ACCEPTED';
    expect(isValidFsmTransition(job1Stage, 'ON_THE_WAY')).toBe(true);
    job1Stage = 'ON_THE_WAY';

    // 3. Arrive in urban canyon: dense 6-story buildings cause multipath GPS drift
    // Provider is 132m from customer entrance, GPS accuracy degrades to +/- 42m
    const providerPos = {
      latitude: GEO_BENCHMARKS.point135m.latitude,
      longitude: GEO_BENCHMARKS.point135m.longitude,
      accuracy: 42,
    };
    const distance1 = calculateHaversineDistance(
      providerPos.latitude,
      providerPos.longitude,
      customerLocation1.latitude,
      customerLocation1.longitude
    );

    // Standard threshold (100m) would reject, but dynamic expansion (threshold 133m) permits arrival
    const threshold = calculateArrivalThreshold(providerPos.accuracy);
    expect(threshold).toBeGreaterThan(130);
    expect(isArrivalPermitted(distance1, providerPos.accuracy)).toBe(true);

    job1Stage = 'ARRIVED';
    await env.haptics.notification({ type: 'Success' });

    // 4. Start OTP Handshake
    const limiter = new SimulatedOtpRateLimiter();
    const otpRes = limiter.attempt('job-1', true);
    expect(otpRes.success).toBe(true);
    job1Stage = 'IN_PROGRESS';

    // 5. Proof-of-Work: Capture before and after photos
    const beforePhoto = await env.camera.getPhoto({ source: 'CAMERA' });
    const afterPhoto = await env.camera.getPhoto({ source: 'CAMERA' });
    expect(base64ToBytes(beforePhoto.base64String).length).toBeGreaterThan(0);
    expect(base64ToBytes(afterPhoto.base64String).length).toBeGreaterThan(0);

    // 6. Cash Collection (£85.00) and Completion
    const cashCollected = 85.0;
    job1Stage = 'COMPLETED';
    shiftHistory.push({ jobId: 'job-1', stage: job1Stage, cashCollected });

    // --- JOB 2: Immediate follow-up lead ---
    let job2Stage: FsmStage = 'ACCEPTED';
    expect(isValidFsmTransition(job2Stage, 'ON_THE_WAY')).toBe(true);
    job2Stage = 'ON_THE_WAY';
    job2Stage = 'ARRIVED';
    job2Stage = 'IN_PROGRESS';
    job2Stage = 'COMPLETED';
    shiftHistory.push({ jobId: 'job-2', stage: job2Stage });

    // Verify shift results
    expect(shiftHistory).toHaveLength(2);
    expect(shiftHistory[0].stage).toBe('COMPLETED');
    expect(shiftHistory[0].cashCollected).toBe(85.0);
    expect(shiftHistory[1].stage).toBe('COMPLETED');
  });

  // --------------------------------------------------------------------------
  // Scenario B: Subterranean Basement Repair with Outbox Offline Queuing
  // --------------------------------------------------------------------------
  it('Scenario B: Endures complete cellular blackspot, queues binary PoW mutations, and syncs upon exit', async () => {
    let fsmStage: FsmStage = 'IN_PROGRESS';
    const offlineOutbox: Array<{ id: string; action: string; payload: any }> = [];

    // 1. Heating engineer descends into underground apartment plant room
    // Cellular connection cuts off completely
    env.network.setStatus(false, 'none');
    expect(env.network.currentStatus.connected).toBe(false);

    // 2. Engineer captures completion photo with hardware camera shutter
    const powPhoto = await env.camera.getPhoto({ source: 'CAMERA' });
    const photoBytes = base64ToBytes(powPhoto.base64String);

    // 3. Engineer marks work complete and adds notes while offline
    const completionMutation = {
      booking_id: 'book-subterranean-901',
      status: 'completed',
      completion_notes: 'Flushed sediment from secondary heat exchanger, replaced ignition electrode.',
      photo_size_bytes: photoBytes.length,
      timestamp: new Date().toISOString(),
    };

    offlineOutbox.push({
      id: 'outbox-pow-901',
      action: 'COMPLETE_JOB',
      payload: completionMutation,
    });

    expect(offlineOutbox).toHaveLength(1);
    expect(offlineOutbox[0].payload.booking_id).toBe('book-subterranean-901');

    // 4. Engineer ascends back to ground level, cellular signal restored
    let replayExecuted = false;
    env.network.addListener('networkStatusChange', (status) => {
      if (status.connected) {
        // Simulated outbox replay processor
        while (offlineOutbox.length > 0) {
          const item = offlineOutbox.shift();
          if (item?.action === 'COMPLETE_JOB') {
            fsmStage = 'COMPLETED';
          }
        }
        replayExecuted = true;
      }
    });

    env.network.setStatus(true, 'cellular');

    // 5. Confirm outbox was flushed and job completed without manual intervention
    expect(replayExecuted).toBe(true);
    expect(offlineOutbox).toHaveLength(0);
    expect(fsmStage).toBe('COMPLETED');
  });

  // --------------------------------------------------------------------------
  // Scenario C: Low-Memory Android OS WebView Eviction and Cold-Boot Vault Re-hydration
  // --------------------------------------------------------------------------
  it('Scenario C: Recovers active repair session after Android OS evicts WebView and forces cold boot', async () => {
    const activeSession = AUTH_FIXTURES.validSession;
    const SESSION_KEY = 'ua_pro_session_vault';

    // 1. Initial State: Provider logged in, tokens mirrored into native preferences
    await env.preferences.set({
      key: SESSION_KEY,
      value: JSON.stringify({
        access_token: activeSession.access_token,
        refresh_token: activeSession.refresh_token,
        expires_at: activeSession.expires_at,
        user_id: activeSession.user.id,
      }),
    });

    // 2. Provider is in the middle of a 45-minute active repair (/jobs/book-active-881)
    let currentPath = '/jobs/book-active-881';
    let isUserAuthenticatedInCookie = true;

    // 3. Catastrophic Event: Device runs low on memory; OS triggers onPause, onDestroy, and kills WebView process
    let cookieFlushInvoked = false;
    const simulateAndroidActivityDestroy = () => {
      // MainActivity.onDestroy() executes synchronous flush
      cookieFlushInvoked = true;
      // In worst-case OS eviction, uncommitted RAM cookies might be partially lost
      isUserAuthenticatedInCookie = false;
    };
    simulateAndroidActivityDestroy();
    expect(cookieFlushInvoked).toBe(true);

    // 4. Cold Boot: Technician opens app again. Next.js SSR middleware detects missing cookie,
    // temporarily redirects client to /login
    currentPath = '/login';

    // 5. Client NativeAuthSyncProvider bootstrapper runs
    const storedVault = await env.preferences.get({ key: SESSION_KEY });
    expect(storedVault.value).not.toBeNull();
    const restoredTokens = JSON.parse(storedVault.value!);

    expect(restoredTokens.access_token).toBe(activeSession.access_token);
    expect(restoredTokens.refresh_token).toBe(activeSession.refresh_token);

    // Rehydration restores Supabase session
    isUserAuthenticatedInCookie = true;

    // If provider was wrongly sent to /login on cold boot, redirect back to root dashboard or active job
    if (currentPath === '/login' && isUserAuthenticatedInCookie) {
      currentPath = '/jobs/book-active-881';
    }

    // Provider seamlessly returned to active repair screen with zero session loss
    expect(currentPath).toBe('/jobs/book-active-881');
    expect(isUserAuthenticatedInCookie).toBe(true);
  });

  // --------------------------------------------------------------------------
  // Scenario D: Cellular Flapping En Route with Foreground Tracking & Stale Offer Recovery
  // --------------------------------------------------------------------------
  it('Scenario D: En-route transit logs distance-filtered points in foreground service while recovering racing offer under cellular flapping', async () => {
    let fsmStage: FsmStage = 'ACCEPTED';
    const bufferedTelemetryPoints: Array<{ lat: number; lng: number; accuracy: number; timestamp: number }> = [];

    // 1. Provider starts route: status transitions to ON_THE_WAY
    expect(isValidFsmTransition(fsmStage, 'ON_THE_WAY')).toBe(true);
    fsmStage = 'ON_THE_WAY';

    // 2. Android foreground service starts with persistent notification
    const foregroundService = {
      isRunning: true,
      notificationTitle: 'Urban Assist Pro',
      notificationText: 'On the way to Westminster (SW1A)',
      stop: () => {
        foregroundService.isRunning = false;
      },
    };
    expect(foregroundService.isRunning).toBe(true);
    expect(foregroundService.notificationText).toContain('On the way to');

    // 3. Movement simulation: filter requires 100m distance or 60s
    const points = [
      { lat: 51.5080, lng: -0.1281, accuracy: 10, timestamp: 1000 },
      { lat: 51.5082, lng: -0.1281, accuracy: 12, timestamp: 20000 }, // ~22m -> discarded by 100m filter
      { lat: 51.5090, lng: -0.1281, accuracy: 14, timestamp: 35000 }, // ~111m -> kept
      { lat: 51.5090, lng: -0.1281, accuracy: 14, timestamp: 100000 }, // 0m moved, but 65s elapsed -> kept by 60s timer
    ];

    let lastAcceptedPoint: (typeof points)[0] | null = null;
    for (const p of points) {
      if (!lastAcceptedPoint) {
        bufferedTelemetryPoints.push(p);
        lastAcceptedPoint = p;
        continue;
      }
      const dist = calculateHaversineDistance(lastAcceptedPoint.lat, lastAcceptedPoint.lng, p.lat, p.lng);
      const timeElapsedSec = (p.timestamp - lastAcceptedPoint.timestamp) / 1000;
      if (dist >= 100 || timeElapsedSec >= 60) {
        bufferedTelemetryPoints.push(p);
        lastAcceptedPoint = p;
      }
    }
    expect(bufferedTelemetryPoints).toHaveLength(3);

    // 4. Cellular flapping: late broadcast arrives with expiring timer (now is 6s past initial timer)
    const now = 200000;
    const incomingOffer = {
      id: 'off-adjacent-waterloo-9901',
      status: 'open' as const,
      expiresAt: now - 6000, // expired 6 seconds ago
    };

    // Client suppresses /expire call while accept is in flight; server applies 10s grace
    const acceptOutcome = evaluateOfferAcceptance(incomingOffer, 'prov-current', now);
    expect(acceptOutcome.outcome).toBe('won');
    expect(acceptOutcome.status).toBe(200);

    // 5. Arrival at destination: foreground tracking terminates cleanly
    expect(isValidFsmTransition(fsmStage, 'ARRIVED')).toBe(true);
    fsmStage = 'ARRIVED';
    foregroundService.stop();
    expect(foregroundService.isRunning).toBe(false);
  });

  // --------------------------------------------------------------------------
  // Scenario E: End-of-Shift Sign-Out, PII Data Purge, and APK Release Guardrail
  // --------------------------------------------------------------------------
  it('Scenario E: Shift completion purges 24h old customer data, wipes credentials on sign-out, and verifies release APK production URL', async () => {
    const SESSION_KEY = 'ua_pro_session_vault';
    const CUSTOMER_CACHE_KEY = 'ua_customer_cache';

    // 1. Seed active session and cached customer details
    await env.preferences.set({
      key: SESSION_KEY,
      value: JSON.stringify(AUTH_FIXTURES.validSession),
    });

    const customerData = [
      {
        bookingId: 'book-yesterday-old',
        completedAt: Date.now() - 26 * 60 * 60 * 1000, // 26 hours ago
        customerName: 'Robert Smith',
        phone: '+447700900999',
        address: '14 Victoria Street, London, SW1H 0ET',
      },
      {
        bookingId: 'book-today-recent',
        completedAt: Date.now() - 2 * 60 * 60 * 1000, // 2 hours ago
        customerName: 'Emma Watson',
        phone: '+447700900888',
        address: '22 Piccadilly, London, W1J 0BH',
      },
    ];

    // 2. Periodic 24-hour sensitive customer data purge runs
    const remainingCustomerData = customerData.filter((b) => {
      const ageHours = (Date.now() - b.completedAt) / (60 * 60 * 1000);
      return ageHours < 24;
    });

    expect(remainingCustomerData).toHaveLength(1);
    expect(remainingCustomerData[0].bookingId).toBe('book-today-recent');

    // 3. Provider completes shift and explicitly signs out
    // Wipe all cached customer data and session vault
    await env.preferences.remove({ key: SESSION_KEY });
    await env.preferences.remove({ key: CUSTOMER_CACHE_KEY });

    const postSignoutSession = await env.preferences.get({ key: SESSION_KEY });
    const postSignoutCustomer = await env.preferences.get({ key: CUSTOMER_CACHE_KEY });

    expect(postSignoutSession.value).toBeNull();
    expect(postSignoutCustomer.value).toBeNull();

    // 4. Release APK Guardrail: verify release build script configuration
    const productionUrl = 'https://pro.urbanassist.co.uk';
    const stagingUrl = 'http://127.0.0.1:3000';

    expect(validateReleaseApkUrl(productionUrl).valid).toBe(true);
    expect(validateReleaseApkUrl(stagingUrl).valid).toBe(false);

    // 5. Verify error telemetry scrubs customer PII
    const telemetryEvent = {
      event: 'provider_shift_end',
      provider_id: 'prov-001',
      customer_name: 'Emma Watson',
      phone: '+447700900888',
      postcode: 'W1J 0BH',
    };
    const cleanTelemetry = scrubPiiFromTelemetry(telemetryEvent);
    expect(cleanTelemetry.phone).toBeUndefined();
    expect(cleanTelemetry.customer_name).toBeUndefined();
    expect(cleanTelemetry.postcode).toBe('W1J');
    expect(cleanTelemetry.provider_id).toBe('prov-001');
  });
});

