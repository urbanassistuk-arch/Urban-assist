/**
 * apps/provider/lib/post-location.ts
 *
 * Push the device's best available position to /api/location.
 *
 * Uses the poor-GPS chain (quick cached fix, then a precise one within a
 * budget) and sends how good the fix is and when it was taken, so the server
 * can tell a live fix from a stale one.
 *
 * Fire-and-forget with silent failure. Location is an enhancement, never a
 * gate — a denied permission or a provider on a desktop must not block going
 * online. Returns whether it landed, for callers that care.
 */

import { getBestPosition } from './native/geolocation';
import { netFetch } from './net';

export async function postCurrentLocation(): Promise<boolean> {
  try {
    const fix = await getBestPosition({ budgetMs: 10_000 });
    if (!fix) return false;
    const res = await netFetch('/api/location', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lat: fix.lat,
        lng: fix.lng,
        accuracy: Number.isFinite(fix.accuracy) ? Math.round(fix.accuracy) : undefined,
        timestamp: fix.timestamp,
        source: fix.source,
      }),
      idempotent: true, // an upsert of the same fix
      maxRetries: 1,
    });
    return res.kind === 'ok';
  } catch {
    return false;
  }
}
