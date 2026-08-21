export type CustomerBookingTab = 'active' | 'completed' | 'cancelled';

export function personInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'UA';
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

export function isPastUnmatched(
  status: string,
  scheduledAt: string | Date,
  now: Date = new Date(),
): boolean {
  return status === 'unmatched' && new Date(scheduledAt).getTime() < now.getTime();
}

export function customerBookingStatusLabel(
  status: string,
  scheduledAt?: string | Date,
  now: Date = new Date(),
): string | undefined {
  if (status !== 'unmatched') return undefined;
  return scheduledAt && isPastUnmatched(status, scheduledAt, now)
    ? 'Not matched'
    : 'Finding a professional';
}

export function bookingBelongsToTab(
  tab: CustomerBookingTab,
  status: string,
  scheduledAt: string | Date,
  now: Date = new Date(),
): boolean {
  if (tab === 'active') return !isPastUnmatched(status, scheduledAt, now);
  if (tab === 'cancelled') return status === 'cancelled' || isPastUnmatched(status, scheduledAt, now);
  return status === 'completed';
}

