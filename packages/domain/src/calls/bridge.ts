import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CONTACT_OPEN_STATUSES } from '../bookings/job-status';

/**
 * Masked calling on one Twilio number.
 *
 * Both sides dial the same bridge number. Twilio hits /api/voice/inbound with the
 * caller's number; we find the caller's live booking and <Dial> the other party with
 * the bridge as caller ID. Neither side ever sees the other's real number, and the
 * route dies with the booking because it only resolves inside the contact window.
 *
 * ponytail: caller-ID lookup on a single shared number. When one person can hold two
 * live jobs at once, this picks the soonest. Upgrade path: per-booking numbers from a
 * pool (Twilio "Proxy"-style) keyed on the dialled number rather than the caller.
 */

/** Digits only — profiles.phone is stored both as 4477… and +4477…. */
export function phoneDigits(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\D/g, '');
}

function xmlEscape(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] as string);
}

export function twimlDial(target: string, callerId: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="${xmlEscape(callerId)}" timeout="25"><Number>${xmlEscape(target)}</Number></Dial></Response>`;
}

export function twimlSay(message: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice" language="en-GB">${xmlEscape(message)}</Say></Response>`;
}

/**
 * Twilio request signature: base64(HMAC-SHA1(authToken, url + Σ(sorted key+value))).
 * Stdlib only — the twilio SDK would be a dependency for one line of HMAC.
 */
export function verifyTwilioSignature(
  authToken: string,
  url: string,
  params: Record<string, string>,
  signature: string | null,
): boolean {
  if (!signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const expected = createHmac('sha1', authToken).update(data).digest('base64');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type CallResolution =
  | { kind: 'dial'; target: string; bookingId: string }
  | { kind: 'no_profile' }
  | { kind: 'no_active_booking' }
  | { kind: 'no_counterpart' };

/** Who should the caller be connected to right now? */
export async function resolveCallTarget(
  admin: SupabaseClient,
  fromPhone: string,
): Promise<CallResolution> {
  const digits = phoneDigits(fromPhone);
  if (!digits) return { kind: 'no_profile' };

  const { data: caller } = await admin
    .from('profiles')
    .select('id')
    .in('phone', [digits, `+${digits}`])
    .limit(1)
    .maybeSingle();
  if (!caller) return { kind: 'no_profile' };

  const { data: booking } = await admin
    .from('bookings')
    .select('id, customer_id, provider_id, scheduled_at')
    .or(`customer_id.eq.${caller.id},provider_id.eq.${caller.id}`)
    .in('status', [...CONTACT_OPEN_STATUSES])
    .not('provider_id', 'is', null)
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!booking) return { kind: 'no_active_booking' };

  const counterpartId = booking.customer_id === caller.id ? booking.provider_id : booking.customer_id;
  const { data: counterpart } = await admin
    .from('profiles')
    .select('phone')
    .eq('id', counterpartId)
    .maybeSingle();
  const target = phoneDigits(counterpart?.phone);
  if (!target) return { kind: 'no_counterpart' };

  return { kind: 'dial', target: `+${target}`, bookingId: booking.id };
}
