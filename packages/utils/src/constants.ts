// ponytail: 90s was tuned for the match-cascade tick that expires and re-routes
// offers server-side; that edge function is not deployed yet, so short offers
// just died silently. Drop back toward 90 once the cascade tick is live.
export const OFFER_TTL_SECONDS = 600;
// Fail fast on a misconfigured VAT rate: money math silently charging 0% or
// NaN% VAT is worse than a crashed boot. NEXT_PUBLIC_VAT_RATE is client-set,
// so validate at module load.
const _vatRaw = (process.env.NEXT_PUBLIC_VAT_RATE ?? '').trim();
const _vat = _vatRaw === '' ? 0.2 : Number(_vatRaw);
if (!Number.isFinite(_vat) || _vat < 0 || _vat > 1) {
  throw new Error(`Invalid NEXT_PUBLIC_VAT_RATE: ${process.env.NEXT_PUBLIC_VAT_RATE}`);
}
export const VAT_RATE = _vat;

/**
 * Human duration for offer-expiry copy. Every "you have N to accept" string must
 * come from here — help and settings both hardcoded "90 seconds" long after the
 * constant moved to 600, telling providers they had 15% of the time they had.
 */
export function durationLabel(seconds: number): string {
  if (seconds % 60 !== 0 || seconds < 60) return `${seconds} seconds`;
  const mins = seconds / 60;
  return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
}

export const OFFER_TTL_LABEL = durationLabel(OFFER_TTL_SECONDS);

/**
 * The cancellation policy, stated once.
 *
 * This is what `cancelBooking` actually enforces: CANCELLABLE_STATUSES is
 * `pending_match | unmatched | assigned`, with no fee and no time window. Three
 * surfaces used to invent their own version — "free up to 2 hours before", and a
 * cancel dialog claiming a 24-hour window with a £10 charge that nothing in the
 * codebase can levy. Any change to the rule belongs in booking-service.ts first
 * and here second.
 *
 * Only the first two sentences are code-backed. The access clause is an
 * operational rule support applies by hand — `cancelBooking` has no concept of
 * access — so it is stated here to keep the customer-facing wording in one
 * place, not because anything enforces it.
 */
export const CANCELLATION_POLICY =
  'Free to cancel any time before your professional sets off. Card payments are refunded in full. If your professional cannot get access at the agreed time, the visit is treated as completed.';

/**
 * Rescheduling, stated once. `rescheduleBooking` only accepts
 * `pending_match | unmatched`; once a professional is assigned the customer
 * cancels (free, see above) and rebooks. Policy pages, terms and the FAQ all
 * render this sentence so they cannot contradict the app again.
 */
export const RESCHEDULE_POLICY =
  'You can reschedule in the app while your booking is still being matched (before a professional is assigned). Once assigned, cancel for free before your professional sets off and rebook.';

/**
 * Support hours and response promise, stated once. Five public pages used to
 * carry five different SLAs ("within 2 hours", "2 business days", …).
 */
export const SUPPORT_EMAIL = 'support@urbanassist.co.uk';
export const SUPPORT_HOURS = '8am–8pm, seven days a week';
export const SUPPORT_SLA = 'We reply within one working day.';

