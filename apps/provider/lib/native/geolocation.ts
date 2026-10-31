/**
 * apps/provider/lib/native/geolocation.ts
 *
 * Feature F09: Native Geolocation Doorstep Telemetry & Geofence Bridge
 *
 * Hardware bridge for high-accuracy GPS location tracking, great-circle Haversine
 * spherical distance calculation, dynamic urban attenuation doorstep geofencing (<=100m - 150m),
 * and provider location telemetry dispatch.
 */

import { Geolocation, type Position, type PositionOptions } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';

export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  altitude?: number | null;
  heading?: number | null;
  speed?: number | null;
}

export interface TelemetryPayload {
  lat: number;
  lng: number;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  heading?: number | null;
  speed?: number | null;
  provider_id?: string;
}

/**
 * Returns true if running in a native Capacitor mobile container (Android/iOS).
 */
export function isNativePlatform(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Great-Circle Haversine distance formula between two GPS coordinates.
 * Authoritative Earth radius: R = 6,371,000 meters (6371 km).
 * Returns distance in meters.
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
 * Evaluates whether device coordinates are within the customer doorstep geofence.
 * If thresholdMeters is explicitly passed, it overrides the dynamic threshold calculation.
 */
export function verifyDoorstepArrival(
  deviceLat: number,
  deviceLon: number,
  customerLat: number,
  customerLon: number,
  thresholdMeters?: number,
  accuracyMeters?: number
): boolean {
  const distance = calculateHaversineDistance(deviceLat, deviceLon, customerLat, customerLon);
  if (thresholdMeters !== undefined) {
    return distance <= thresholdMeters;
  }
  return isArrivalPermitted(distance, accuracyMeters ?? 10);
}

/**
 * Queries the device's current location with high accuracy.
 * Executes native Geolocation bridge when on Android, with automatic fallback to Web Geolocation API.
 */
export async function getNativeCurrentPosition(
  options?: PositionOptions
): Promise<Coordinates | null> {
  const opts: PositionOptions = {
    enableHighAccuracy: options?.enableHighAccuracy ?? true,
    timeout: options?.timeout ?? 12000,
    maximumAge: options?.maximumAge ?? 10000,
  };

  // 1. Native Capacitor Android bridge
  if (isNativePlatform()) {
    try {
      let perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted') {
        perm = await Geolocation.requestPermissions();
        if (perm.location !== 'granted') {
          console.warn('[NativeGeolocation] Permission denied by user');
          return null;
        }
      }

      const position: Position = await Geolocation.getCurrentPosition(opts);
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp,
        altitude: position.coords.altitude ?? null,
        heading: position.coords.heading ?? null,
        speed: position.coords.speed ?? null,
      };
    } catch (err) {
      console.warn('[NativeGeolocation] Native GPS fix failed:', err);
      return null;
    }
  }

  // 2. Web Browser Fallback (development, desktop, standard WebView)
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: opts.enableHighAccuracy,
          timeout: opts.timeout,
          maximumAge: opts.maximumAge,
        });
      });

      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: pos.timestamp,
        altitude: pos.coords.altitude ?? null,
        heading: pos.coords.heading ?? null,
        speed: pos.coords.speed ?? null,
      };
    } catch (err) {
      console.warn('[NativeGeolocation] Web GPS fix failed:', err);
      return null;
    }
  }

  return null;
}

/**
 * Dispatches location telemetry to /api/location.
 * Payload includes both short keys (lat, lng) for backward compatibility with existing route schemas
 * and extended properties (accuracy, timestamp, heading, speed) for real-time tracking.
 */
export async function postLocationTelemetry(
  coords: Coordinates,
  providerId?: string
): Promise<boolean> {
  try {
    const payload: TelemetryPayload = {
      lat: coords.latitude,
      lng: coords.longitude,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      timestamp: coords.timestamp,
      heading: coords.heading ?? null,
      speed: coords.speed ?? null,
      ...(providerId ? { provider_id: providerId } : {}),
    };

    const res = await fetch('/api/location', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

    return res.ok;
  } catch (error) {
    console.warn('[NativeGeolocation] Failed to dispatch location telemetry:', error);
    return false;
  }
}
