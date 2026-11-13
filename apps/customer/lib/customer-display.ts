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


// Chef on Demand lives in its own table with its own 5-state machine, so the
// bookings-list tabs need a separate mapping (and never isPastUnmatched).
export const CHEF_TAB_STATUSES: Record<CustomerBookingTab, readonly string[]> = {
  active: ['requested', 'quoted', 'confirmed'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

const CHEF_STATUS: Record<string, { label: string; tone: 'accent' | 'success' | 'muted' | 'warning' | 'ink' }> = {
  requested: { label: 'Request received', tone: 'muted' },
  quoted: { label: 'Quote ready', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'accent' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'muted' },
};

export function chefStatusDisplay(status: string) {
  return CHEF_STATUS[status] ?? { label: status, tone: 'muted' as const };
}

/** Newest first across service and chef rows (each carries its own sort date). */
export function sortByDateDesc<T extends { sortAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime());
}
