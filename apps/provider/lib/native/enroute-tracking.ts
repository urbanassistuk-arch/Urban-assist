/**
 * En-route location tracking (P3-2 of the provider poor-network plan).
 *
 * While a provider is "on the way", an Android foreground service (persistent
 * "On the way to <area>" notification) keeps reporting their position, even
 * while they navigate in Google Maps with this app in the background. That is
 * what moves the customer's live map.
 *
 * Owner decision: foreground service ONLY — no ACCESS_BACKGROUND_LOCATION.
 * The service is started from the foreground (the swipe), which Android allows
 * with FOREGROUND_SERVICE_LOCATION alone.
 *
 * Poor signal: Android throttles WebView HTTP ~5 min after backgrounding, and
 * cells drop. Only the NEWEST fix matters for the map, so we keep one pending
 * fix, send it at most once a minute (the /api/location rate limit is
 * 60/15min), and re-send the latest after a failure. No trail is stored.
 */
import { registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation';
import { isNativePlatform } from './geolocation';
import { netFetch } from '../net';

export const SEND_INTERVAL_MS = 60_000;
export const DISTANCE_FILTER_M = 100;
/** Safety stop: a provider who never marks arrived must not be tracked forever. */
export const MAX_TRACKING_MS = 3 * 60 * 60 * 1000;

type Fix = { lat: number; lng: number; accuracy: number; timestamp: number };
type Sender = (fix: Fix) => Promise<boolean>;

async function sendFix(fix: Fix): Promise<boolean> {
  const res = await netFetch('/api/location', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      lat: fix.lat,
      lng: fix.lng,
      accuracy: Number.isFinite(fix.accuracy) ? Math.round(fix.accuracy) : undefined,
      timestamp: fix.timestamp,
      source: 'gps',
    }),
    idempotent: true,
    maxRetries: 0,
    timeoutMs: 15_000,
  });
  return res.kind === 'ok';
}

export function createEnRouteTracker(deps: {
  plugin: Pick<BackgroundGeolocationPlugin, 'addWatcher' | 'removeWatcher'>;
  send?: Sender;
  now?: () => number;
}) {
  const send = deps.send ?? sendFix;
  const now = deps.now ?? Date.now;
  let watcherId: string | null = null;
  let bookingId: string | null = null;
  let pending: Fix | null = null;
  let lastSentAt = 0;
  let sending = false;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let stopTimer: ReturnType<typeof setTimeout> | undefined;

  async function flush(): Promise<void> {
    clearTimeout(flushTimer);
    if (!pending || sending) return;
    const wait = lastSentAt + SEND_INTERVAL_MS - now();
    if (wait > 0) {
      flushTimer = setTimeout(() => void flush(), wait);
      return;
    }
    const fix = pending;
    sending = true;
    let ok = false;
    try {
      ok = await send(fix);
    } catch {
      ok = false;
    } finally {
      sending = false;
    }
    lastSentAt = now();
    // A newer fix may have arrived while sending; only clear what we sent.
    if (ok && pending === fix) pending = null;
    // Failure (or a newer fix): try again after the interval with the latest.
    if (pending) flushTimer = setTimeout(() => void flush(), SEND_INTERVAL_MS);
  }

  function onLocation(location?: Location, error?: { code?: string }) {
    if (error || !location) return; // NOT_AUTHORIZED etc.: tracking is optional
    pending = {
      lat: location.latitude,
      lng: location.longitude,
      accuracy: location.accuracy,
      timestamp: location.time ?? now(),
    };
    void flush();
  }

  return {
    /** Idempotent per booking. `area` is shown on the lock screen: keep it coarse. */
    async start(forBookingId: string, area: string): Promise<void> {
      if (watcherId && bookingId === forBookingId) return;
      if (watcherId) await this.stop();
      bookingId = forBookingId;
      try {
        watcherId = await deps.plugin.addWatcher(
          {
            backgroundTitle: 'Urban Assist — on a job',
            backgroundMessage: area ? `On the way to ${area}` : 'On the way to your job',
            requestPermissions: true,
            stale: false,
            distanceFilter: DISTANCE_FILTER_M,
          },
          onLocation,
        );
      } catch {
        watcherId = null;
        bookingId = null;
        return;
      }
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => void this.stop(), MAX_TRACKING_MS);
    },

    /** Stop tracking; sends the last pending fix first if it can. */
    async stop(): Promise<void> {
      clearTimeout(stopTimer);
      const id = watcherId;
      watcherId = null;
      bookingId = null;
      if (id) {
        try {
          await deps.plugin.removeWatcher({ id });
        } catch {
          /* already gone */
        }
      }
      if (pending && !sending) {
        lastSentAt = 0; // final fix goes out now, not in a minute
        await flush();
      }
      clearTimeout(flushTimer);
      pending = null;
    },

    get trackingBookingId() {
      return bookingId;
    },
  };
}

let shared: ReturnType<typeof createEnRouteTracker> | null = null;

/** The app-wide tracker; a no-op outside the native APK. */
export function enRouteTracker() {
  if (!isNativePlatform()) {
    return { start: async () => {}, stop: async () => {}, trackingBookingId: null as string | null };
  }
  shared ??= createEnRouteTracker({
    plugin: registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation'),
  });
  return shared;
}

/** Coarse area for the lock-screen notification: the outward postcode only. */
export function notificationArea(postcode: string | null | undefined): string {
  const outward = (postcode ?? '').trim().toUpperCase().split(/\s+/)[0] ?? '';
  return /^[A-Z]{1,2}\d[A-Z\d]?$/.test(outward) ? outward : '';
}
