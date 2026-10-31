/**
 * @urban-assist/native
 *
 * Capacitor bridges shared by the provider and customer shells. Every bridge
 * no-ops (or falls back to the web) unless Capacitor.isNativePlatform().
 */

// session-vault, push and haptics each define an identical isNativePlatform();
// name one explicitly so the star re-exports below aren't ambiguous.
export { isNativePlatform } from './session-vault';
export * from './session-vault';
export * from './push';
export * from './haptics';
export * from './app-lifecycle';
