/**
 * Contract Validators, Pure Mathematical Oracles, and Parsing Functions
 * for Urban Assist Pro Capacitor Android APK E2E Tests
 */

import { FsmStage, VALID_FSM_TRANSITIONS } from './fixtures';

/**
 * Great-Circle Haversine distance formula between two GPS coordinates.
 * Authoritative Earth radius: R = 6,371,000 meters.
 * Derived from docs/plans/provider-android-apk-capacitor-engineering-plan.md § 4.3 & 5.1
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Dynamic arrival geofence threshold calculation.
 * Standard threshold: 100m.
 * In dense urban canyons with GPS attenuation (accuracy > 20m), dynamically expands up to 150m max.
 */
export function calculateArrivalThreshold(accuracyMeters: number = 10): number {
  if (accuracyMeters <= 20) {
    return 100;
  }
  // Linear dynamic expansion: reaching up to 150m at 40m attenuation
  const expanded = 100 + (accuracyMeters - 20) * 2.5;
  return Math.min(150, Math.round(expanded * 10) / 10);
}

/**
 * Evaluates whether doorstep arrival is valid given distance and GPS accuracy.
 */
export function isArrivalPermitted(distanceMeters: number, accuracyMeters: number = 10): boolean {
  const threshold = calculateArrivalThreshold(accuracyMeters);
  return distanceMeters <= threshold;
}

/**
 * In-memory base64 decoder converting directly to raw byte array/buffer.
 * Verifies that image data bypasses Chromium WebView mixed-content security blocks.
 */
export function base64ToBytes(base64Data: string): Uint8Array {
  // Strip optional data URI prefix if present
  const cleanBase64 = base64Data.replace(/^data:[a-z/]+;base64,/, '');
  if (!cleanBase64 || cleanBase64.trim() === '') {
    throw new Error('Base64 payload is empty');
  }
  // Validate standard base64 characters
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    throw new Error('Base64 string contains invalid characters');
  }

  // Cross-environment decoding (Node Buffer or atob)
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(cleanBase64, 'base64');
    return new Uint8Array(buf);
  } else if (typeof atob === 'function') {
    const binaryStr = atob(cleanBase64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }
  throw new Error('No base64 decoder available in current runtime');
}

/**
 * Validates start OTP code format.
 * Must be exactly 4 decimal digits.
 */
export function validateOtpInput(code: unknown): { valid: boolean; reason?: string } {
  if (typeof code !== 'string') {
    return { valid: false, reason: 'OTP code must be a string' };
  }
  if (code.trim().length !== 4) {
    return { valid: false, reason: 'OTP must be exactly 4 characters long' };
  }
  if (!/^\d{4}$/.test(code)) {
    return { valid: false, reason: 'OTP code must contain only numeric digits (0-9)' };
  }
  return { valid: true };
}

/**
 * In-memory simulation of Redis Rate Limiter for OTP verification.
 * Mandate: Max 5 consecutive failed attempts per 15-minute window.
 */
export class SimulatedOtpRateLimiter {
  private attempts: Map<string, { count: number; lockedUntil: number }> = new Map();
  private maxAttempts = 5;
  private lockoutDurationMs = 15 * 60 * 1000;

  public attempt(bookingId: string, isCorrect: boolean): { success: boolean; status: number; message: string } {
    const now = Date.now();
    const state = this.attempts.get(bookingId) || { count: 0, lockedUntil: 0 };

    if (state.lockedUntil > now) {
      const waitMinutes = Math.ceil((state.lockedUntil - now) / 60000);
      return {
        success: false,
        status: 429,
        message: `Too many failed attempts. Code locked for ${waitMinutes} more minutes.`,
      };
    }

    if (isCorrect) {
      this.attempts.delete(bookingId);
      return { success: true, status: 200, message: 'OTP verified successfully' };
    }

    state.count += 1;
    if (state.count >= this.maxAttempts) {
      state.lockedUntil = now + this.lockoutDurationMs;
      this.attempts.set(bookingId, state);
      return {
        success: false,
        status: 429,
        message: 'Too many failed attempts. Account locked from further attempts.',
      };
    }

    this.attempts.set(bookingId, state);
    return {
      success: false,
      status: 400,
      message: `Invalid code. ${this.maxAttempts - state.count} attempts remaining.`,
    };
  }

  public reset(bookingId: string) {
    this.attempts.delete(bookingId);
  }
}

/**
 * Validates FSM transition legality.
 */
export function isValidFsmTransition(from: FsmStage, to: FsmStage): boolean {
  const allowed = VALID_FSM_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

/**
 * Validates package.json scaffolding for Capacitor 6.x and native plugins.
 */
export function validatePackageJsonScaffolding(pkg: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };

  const requiredPackages = [
    '@capacitor/core',
    '@capacitor/android',
    '@capacitor/camera',
    '@capacitor/geolocation',
    '@capacitor/push-notifications',
    '@capacitor/app',
    '@capacitor/haptics',
    '@capacitor/network',
    '@capacitor/status-bar',
    '@capacitor/splash-screen',
    '@capacitor/keyboard',
    '@capacitor/preferences',
    '@capacitor/browser',
    '@capacitor/cli',
  ];

  for (const dep of requiredPackages) {
    if (!deps[dep]) {
      errors.push(`Missing required Capacitor dependency: ${dep}`);
    }
  }

  const scripts = pkg.scripts || {};
  const requiredScripts = ['cap:sync', 'cap:open', 'cap:build:debug', 'cap:build:release'];
  for (const s of requiredScripts) {
    if (!scripts[s]) {
      errors.push(`Missing required npm script in package.json: ${s}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates capacitor.config.ts configuration values against specification.
 */
export function validateCapacitorConfig(config: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (config.appId !== 'uk.co.urbanassist.provider') {
    errors.push(`Invalid appId: expected 'uk.co.urbanassist.provider', received '${config.appId}'`);
  }
  if (config.appName !== 'Urban Assist Pro') {
    errors.push(`Invalid appName: expected 'Urban Assist Pro', received '${config.appName}'`);
  }
  if (config.webDir !== 'public') {
    errors.push(`Invalid webDir: expected 'public', received '${config.webDir}'`);
  }

  const server = config.server || {};
  if (server.errorPath !== 'offline.html') {
    errors.push(`Invalid server.errorPath: expected 'offline.html', received '${server.errorPath}'`);
  }

  if (!Array.isArray(server.allowNavigation) || !server.allowNavigation.includes('pro.urbanassist.co.uk')) {
    errors.push(`server.allowNavigation must include 'pro.urbanassist.co.uk'`);
  }

  const plugins = config.plugins || {};
  if (!plugins.SplashScreen || plugins.SplashScreen.backgroundColor !== '#092634') {
    errors.push(`SplashScreen plugin must configure backgroundColor '#092634'`);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates offline.html fallback asset content.
 */
export function validateOfflineHtml(htmlContent: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!htmlContent.includes('#092634') && !htmlContent.includes('var(--ink)')) {
    errors.push('Missing Urban Assist ink brand color (#092634)');
  }
  if (!htmlContent.includes('#FF6E42') && !htmlContent.includes('var(--accent)')) {
    errors.push('Missing Urban Assist accent brand color (#FF6E42)');
  }
  if (!htmlContent.includes('retryConnection') && !htmlContent.includes('retry-btn')) {
    errors.push('Missing retry connection handler or button');
  }
  if (!htmlContent.includes("window.addEventListener('online'") && !htmlContent.includes('addEventListener("online"')) {
    errors.push("Missing auto-reconnect window.addEventListener('online') handler");
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates MainActivity.java source code implementation.
 */
export function validateMainActivityJava(javaContent: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!javaContent.includes('package uk.co.urbanassist.provider;')) {
    errors.push('MainActivity.java must declare package uk.co.urbanassist.provider');
  }
  if (!javaContent.includes('extends BridgeActivity')) {
    errors.push('MainActivity must extend BridgeActivity');
  }
  if (!javaContent.includes('CookieManager.getInstance().flush()')) {
    errors.push('MainActivity must call CookieManager.getInstance().flush()');
  }
  if (!javaContent.includes('onPause') || !javaContent.includes('onDestroy')) {
    errors.push('MainActivity must hook onPause and onDestroy lifecycle methods');
  }
  if (!javaContent.includes('setAcceptThirdPartyCookies')) {
    errors.push('MainActivity must explicitly enable setAcceptThirdPartyCookies');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates AndroidManifest.xml structure and permissions.
 */
export function validateAndroidManifest(manifestContent: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.CAMERA',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.WAKE_LOCK',
  ];

  for (const perm of requiredPermissions) {
    if (!manifestContent.includes(perm)) {
      errors.push(`AndroidManifest.xml missing permission: ${perm}`);
    }
  }

  if (!manifestContent.includes('android:launchMode="singleTask"')) {
    errors.push('MainActivity activity in manifest must specify launchMode="singleTask"');
  }

  if (!manifestContent.includes('pro.urbanassist.co.uk')) {
    errors.push('AndroidManifest.xml missing deep linking intent-filter for pro.urbanassist.co.uk');
  }

  if (!manifestContent.includes('job_offers')) {
    errors.push('AndroidManifest.xml missing FCM default_notification_channel_id "job_offers"');
  }

  return { valid: errors.length === 0, errors };
}

// ============================================================================
// Extended Hardening Blueprints & Oracles (Features 1 - 35)
// ============================================================================

/**
 * F01: Validates UUIDv4 format for persistent client_event_id.
 */
export function validateClientEventId(id: unknown): { valid: boolean; reason?: string } {
  if (typeof id !== 'string') {
    return { valid: false, reason: 'client_event_id must be a string' };
  }
  const uuidv4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidv4Regex.test(id)) {
    return { valid: false, reason: 'client_event_id must be a valid UUIDv4' };
  }
  return { valid: true };
}

/**
 * F02: Outbox Response Classifier
 * Maps HTTP status codes, error payloads, and state comparisons to strict replayer outcomes:
 * 'applied' | 'duplicate' | 'retry' | 'auth' | 'needs_attention' | 'dead_letter'
 */
export type ReplayerOutcome = 'applied' | 'duplicate' | 'retry' | 'auth' | 'needs_attention' | 'dead_letter';

export const STATUS_LADDER = ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed', 'cancelled'] as const;
export type JobStatus = typeof STATUS_LADDER[number];

export function isAtOrPastStatus(currentStatus?: string, targetStatus?: string): boolean {
  if (!currentStatus || !targetStatus) return false;
  const currentIndex = STATUS_LADDER.indexOf(currentStatus as JobStatus);
  const targetIndex = STATUS_LADDER.indexOf(targetStatus as JobStatus);
  if (currentIndex === -1 || targetIndex === -1) return false;
  return currentIndex >= targetIndex;
}

export function classifyReplayResponse(
  statusCode: number,
  body?: any,
  context?: { serverStatus?: string; targetStatus?: string }
): ReplayerOutcome {
  if (statusCode >= 200 && statusCode < 300) {
    if (body?.duplicate === true) {
      return 'duplicate';
    }
    return 'applied';
  }

  if (statusCode === 408 || statusCode === 429 || statusCode >= 500) {
    return 'retry';
  }

  if (statusCode === 401) {
    return 'auth';
  }

  if (statusCode === 400) {
    const errorCode = body?.code || body?.error;
    if (errorCode === 'invalid_start_code') {
      return 'needs_attention';
    }
    if (errorCode === 'invalid_status_transition') {
      if (context?.serverStatus && context?.targetStatus && isAtOrPastStatus(context.serverStatus, context.targetStatus)) {
        return 'duplicate';
      }
      return 'dead_letter';
    }
    return 'dead_letter';
  }

  return 'dead_letter';
}

/**
 * F03: Jittered Exponential Backoff
 * Base: 5s doubling up to 5min (300,000ms), +/- 20% randomized jitter.
 */
export function calculateBackoffDelay(
  attempts: number,
  jitterFraction: number = 0.2,
  randomFn: () => number = Math.random
): number {
  if (attempts <= 0) return 1000;
  const baseMs = Math.min(300_000, 5000 * Math.pow(2, attempts - 1));
  const jitterRange = baseMs * jitterFraction;
  const jitter = (randomFn() * 2 - 1) * jitterRange; // between -jitterRange and +jitterRange
  const finalDelay = Math.round(baseMs + jitter);
  return Math.max(1000, Math.min(360_000, finalDelay));
}

/**
 * F10: Tri-State Connectivity Derivation
 * Combines @capacitor/network, navigator.onLine, and lightweight HEAD /api/health RTT probes.
 */
export type ConnectivityState = 'online' | 'weak' | 'offline';

export function deriveConnectivityState(
  capacitorConnected: boolean,
  navigatorOnline: boolean,
  healthRttMs: number | null
): ConnectivityState {
  if (!capacitorConnected || !navigatorOnline || healthRttMs === null) {
    return 'offline';
  }
  if (healthRttMs > 1000) {
    return 'weak';
  }
  return 'online';
}

/**
 * F12: Idempotent Offer Acceptance Locking Oracle
 * 10s grace on expired offers, duplicate success if already won by provider.
 */
export function evaluateOfferAcceptance(
  offer: { id: string; status: 'open' | 'accepted' | 'expired'; lockedByProviderId?: string; expiresAt: number },
  providerId: string,
  now: number
): { outcome: 'won' | 'duplicate_win' | 'conflict_taken' | 'expired'; status: number } {
  if (offer.status === 'accepted' && offer.lockedByProviderId === providerId) {
    return { outcome: 'duplicate_win', status: 200 };
  }
  if (offer.status === 'accepted' && offer.lockedByProviderId !== providerId) {
    return { outcome: 'conflict_taken', status: 409 };
  }
  // 10s grace period on expiration
  const gracePeriodMs = 10_000;
  if (now > offer.expiresAt + gracePeriodMs) {
    return { outcome: 'expired', status: 410 };
  }
  return { outcome: 'won', status: 200 };
}

/**
 * F18 & F19: Photo Decoupling and Adaptive Compression Oracle
 * Target <= 400KB, max 1280px q0.7 (or 1024px on data-saver).
 */
export function validatePhotoCompression(photo: {
  width: number;
  height: number;
  quality: number;
  sizeBytes: number;
  isDataSaver?: boolean;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const maxDimension = photo.isDataSaver ? 1024 : 1280;

  if (photo.sizeBytes > 400 * 1024) {
    errors.push(`Compressed photo exceeds 400KB budget: ${Math.round(photo.sizeBytes / 1024)}KB`);
  }
  if (photo.width > maxDimension || photo.height > maxDimension) {
    errors.push(`Dimensions exceed max ${maxDimension}px: ${photo.width}x${photo.height}`);
  }
  if (photo.quality > 0.7) {
    errors.push(`JPEG compression quality exceeds 0.7: ${photo.quality}`);
  }

  return { valid: errors.length === 0, errors };
}

/**
 * F20: Service Worker 4s Navigation Caching Oracle
 */
export function simulateServiceWorkerNavigation(
  url: string,
  networkLatencyMs: number,
  cachedResponseAvailable: boolean
): { source: 'network' | 'cache' | 'offline_fallback'; headers: Record<string, string>; status: number } {
  if (url.startsWith('/api/')) {
    // API endpoints are NEVER cached by SW
    return { source: 'network', headers: {}, status: networkLatencyMs < 15000 ? 200 : 504 };
  }

  const isCoreRoute = ['/', '/schedule'].includes(url) || /^\/(jobs|offers)\/[a-z0-9-]+$/.test(url);
  if (!isCoreRoute) {
    return { source: 'network', headers: {}, status: 200 };
  }

  // 4-second network race
  if (networkLatencyMs <= 4000) {
    return { source: 'network', headers: { 'cache-control': 'no-cache' }, status: 200 };
  }

  if (cachedResponseAvailable) {
    return {
      source: 'cache',
      headers: { 'x-ua-cached': '1', 'cache-control': 'public, max-age=86400' },
      status: 200,
    };
  }

  return {
    source: 'offline_fallback',
    headers: { 'content-type': 'text/html' },
    status: 200,
  };
}

/**
 * F27 & F28: Non-Blocking Doorstep Arrival Geolocation Oracle
 * Doorstep arrival MUST NEVER be blocked by absent or poor GPS.
 */
export function evaluateDoorstepArrivalConfidence(
  coords: { latitude: number; longitude: number; accuracy?: number } | null,
  permission: 'granted' | 'denied' | 'prompt'
): { permitted: boolean; confidence: 'high' | 'low' | 'none'; source: 'gps' | 'cached' | 'manual' | 'none' } {
  if (permission === 'denied' || !coords) {
    return { permitted: true, confidence: 'none', source: 'none' };
  }
  if (coords.accuracy && coords.accuracy > 40) {
    return { permitted: true, confidence: 'low', source: 'gps' };
  }
  return { permitted: true, confidence: 'high', source: 'gps' };
}

/**
 * F31: Matching Location Staleness Cutoff (30 minutes)
 */
export function isLocationStaleForMatching(updatedAtEpochMs: number, nowEpochMs: number = Date.now()): boolean {
  const thirtyMinutesMs = 30 * 60 * 1000;
  return nowEpochMs - updatedAtEpochMs > thirtyMinutesMs;
}

/**
 * F32: Inactivity Offline Heartbeat Threshold (2 hours)
 */
export function isProviderInactivityExpired(lastHeartbeatMs: number, nowEpochMs: number = Date.now()): boolean {
  const twoHoursMs = 2 * 60 * 60 * 1000;
  return nowEpochMs - lastHeartbeatMs > twoHoursMs;
}

/**
 * F33: APK Release URL Guardrail
 * Asserts server.url points to production domain before compiling release APK.
 */
export function validateReleaseApkUrl(url: string): { valid: boolean; error?: string } {
  if (!url || typeof url !== 'string') {
    return { valid: false, error: 'server.url must be defined' };
  }
  if (url.includes('localhost') || url.includes('127.0.0.1') || url.startsWith('http://')) {
    return { valid: false, error: `Release build cannot use development or cleartext URL: ${url}` };
  }
  if (url !== 'https://pro.urbanassist.co.uk') {
    return { valid: false, error: `Release build must point to https://pro.urbanassist.co.uk, received: ${url}` };
  }
  return { valid: true };
}

/**
 * F35: PII Telemetry Scrubber Oracle
 */
export function scrubPiiFromTelemetry(payload: Record<string, any>): Record<string, any> {
  const scrubbed = { ...payload };
  const piiKeys = ['phone', 'email', 'name', 'customer_name', 'address_line_1', 'full_address', 'postcode'];
  for (const key of piiKeys) {
    if (key in scrubbed) {
      if (key === 'postcode' && typeof scrubbed[key] === 'string') {
        // Retain only outward code (e.g. SW1A from SW1A 1AA)
        scrubbed[key] = scrubbed[key].split(' ')[0];
      } else {
        delete scrubbed[key];
      }
    }
  }
  return scrubbed;
}

