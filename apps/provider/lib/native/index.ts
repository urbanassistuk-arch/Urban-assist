/**
 * apps/provider/lib/native/index.ts
 *
 * Master barrel export for all native Capacitor hardware bridges: the shared
 * ones from @urban-assist/native plus the provider-only camera and geolocation.
 */

// geolocation also defines isNativePlatform(); name one so the stars aren't ambiguous.
export { isNativePlatform } from '@urban-assist/native';
export * from '@urban-assist/native';
export * from './camera';
export * from './geolocation';
