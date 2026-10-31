/**
 * apps/provider/lib/post-location.ts
 *
 * Push the device's current position to /api/location.
 *
 * Refactored to leverage the native geolocation bridge with high-accuracy fixes
 * and automatic fallback across native and web platforms.
 *
 * Fire-and-forget with silent failure. Location is an enhancement, never a
 * gate — a denied permission or a provider on a desktop must not block going online
 * or advancing a job status. Returns whether it landed, for callers that care.
 */

import { getNativeCurrentPosition, postLocationTelemetry } from './native/geolocation';

export async function postCurrentLocation(): Promise<boolean> {
  try {
    const pos = await getNativeCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 30000,
    });

    if (!pos) return false;
    return await postLocationTelemetry(pos);
  } catch {
    // Fire-and-forget: location is an enhancement, never a hard blocker
    return false;
  }
}
