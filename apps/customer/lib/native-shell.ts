/**
 * Pure helpers for the customer Capacitor shell. No Capacitor import here, so
 * they unit-test in node and cost nothing in the web bundle.
 */

/** Android channel customer pushes land in; notification-dispatch targets the same id. */
export const BOOKING_UPDATES_CHANNEL = {
  id: 'booking_updates',
  name: 'Booking updates',
  description: 'Booking status, messages and account notices',
} as const;

/**
 * ponytail: native push is flag-gated because PushNotifications.register() (and
 * unregister(), which calls FirebaseMessaging.getInstance()) crashes the app
 * natively without a real google-services.json. Flip
 * NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH=true once the owner adds it.
 * The literal process.env read lets Next inline it at build time.
 */
export function nativePushEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH === 'true';
}

/** Same-origin path only (`/x`, never `//host` or `/\host`); anything else → fallback. */
export function safeInternalPath(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return fallback;
  if (raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  return raw;
}

// Booking ids are uuids; anything else (e.g. `../x`) must not become a path.
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

function id(value: unknown): string | null {
  return typeof value === 'string' && ID_RE.test(value) ? value : null;
}

/**
 * Maps a tapped push (flattened FCM data: top-level keys over the parsed
 * `payload` JSON, as @urban-assist/native passes it) to a customer route.
 * null = open the app where it is, no navigation.
 *
 * Order matters: message.new payloads also carry booking_id.
 * Chef: no producer inserts chef-typed notifications today; the mapping is
 * forward-compatible for `chef_booking_id` or a `chef.*` type with booking_id.
 */
export function resolveCustomerPushRoute(data: Record<string, unknown>): string | null {
  const type = typeof data.type === 'string' ? data.type : '';

  if (type.startsWith('message.')) return '/messages';

  const chefId = id(data.chef_booking_id) ?? (type.startsWith('chef.') ? id(data.booking_id) : null);
  if (chefId) return `/bookings/chef/${chefId}`;

  const bookingId = id(data.booking_id);
  if (bookingId) return `/bookings/${bookingId}`;

  // admin.message carries an in-app `link` (zod-validated server-side; re-check here).
  const link = safeInternalPath(data.link, '');
  return link || null;
}
