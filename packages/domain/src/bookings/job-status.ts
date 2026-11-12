/**
 * Which job statuses a provider may move a booking to, from each current status.
 *
 * The lifecycle is strictly forward: no going back to an earlier step, no skipping
 * the arrival/start-code checkpoint, and once in_progress the only exit is completed —
 * a provider cannot cancel work they have already started.
 *
 * Lives in its own dependency-free module because client components import it:
 * booking-service.ts pulls the matching engine, which pulls firebase-admin, and any
 * client bundle that traverses that chain fails to compile on grpc's node builtins.
 * Import via `@urban-assist/domain/job-status` from 'use client' code.
 */
export const JOB_STATUS_TRANSITIONS: Record<string, string[]> = {
  assigned: ['on_the_way', 'cancelled'],
  on_the_way: ['arrived', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
};

/**
 * Position of each status in the forward provider lifecycle. Mirrors the rank
 * CASE in public.apply_provider_job_event; job-status.test.ts fails if the two
 * (or the transition table above) drift apart. Pre-assignment states share 0.
 */
export const JOB_STATUS_RANK: Record<string, number> = {
  pending_match: 0,
  unmatched: 0,
  assigned: 1,
  on_the_way: 2,
  arrived: 3,
  in_progress: 4,
  completed: 5,
};

export function canProviderCancel(status: string): boolean {
  return JOB_STATUS_TRANSITIONS[status]?.includes('cancelled') ?? false;
}

/**
 * One booking-status vocabulary for customer, provider and admin.
 *
 * Previously three maps disagreed — `assigned` read "Scheduled/accent" to the
 * customer and "Upcoming/muted" to the provider, so the same booking looked like
 * two different states depending on which app support had open.
 */
export type BookingStatusTone = 'accent' | 'success' | 'danger' | 'muted' | 'warning' | 'ink';

const STATUS_LABELS: Record<string, string> = {
  pending_match: 'Matching',
  assigned: 'Scheduled',
  on_the_way: 'On the way',
  arrived: 'Arrived',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  unmatched: 'Unmatched',
  disputed: 'Disputed',
};

const STATUS_TONES: Record<string, BookingStatusTone> = {
  pending_match: 'accent',
  assigned: 'accent',
  on_the_way: 'warning',
  arrived: 'warning',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'danger',
  unmatched: 'danger',
  disputed: 'danger',
};

export function bookingStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

export function bookingStatusTone(status: string): BookingStatusTone {
  return STATUS_TONES[status] ?? 'muted';
}

/** True when the string is part of the booking lifecycle vocabulary above. */
export function isBookingStatus(status: string): boolean {
  return status in STATUS_TONES;
}

/**
 * Statuses during which customer and provider may contact each other (chat, call).
 * Opens at assignment and closes the moment the job completes or is cancelled:
 * after that, help goes through support, not the other party. Shared by the
 * message API, the customer booking page and the provider job page so the
 * composer, the call buttons and the server agree.
 */
export const CONTACT_OPEN_STATUSES = ['assigned', 'on_the_way', 'arrived', 'in_progress'] as const;

export function isContactOpen(status: string | null | undefined): boolean {
  return (CONTACT_OPEN_STATUSES as readonly string[]).includes(status ?? '');
}

/**
 * Clamp a client-reported event time to something the server will trust.
 *
 * Offline-queued transitions (provider app outbox) carry the moment the
 * provider actually swiped. The server stamps arrived_at/started_at/etc. with
 * it so a job finished in a basement is not recorded as finishing when the
 * phone found signal — but only inside a window: up to 24h in the past (a day
 * offline is plausible, a week is a bug or a lie) and 2 minutes of clock skew
 * into the future. Anything else, or anything unparseable, becomes `now`.
 */
export const OCCURRED_AT_MAX_PAST_MS = 24 * 60 * 60_000;
export const OCCURRED_AT_MAX_FUTURE_MS = 2 * 60_000;

export function clampOccurredAt(input: string | null | undefined, now: Date = new Date()): string {
  const fallback = now.toISOString();
  if (!input) return fallback;
  const t = Date.parse(input);
  if (Number.isNaN(t)) return fallback;
  const delta = t - now.getTime();
  if (delta < -OCCURRED_AT_MAX_PAST_MS || delta > OCCURRED_AT_MAX_FUTURE_MS) return fallback;
  return new Date(t).toISOString();
}
