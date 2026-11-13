import { describe, expect, it } from 'vitest';
import {
  bookingBelongsToTab,
  CHEF_TAB_STATUSES,
  chefStatusDisplay,
  sortByDateDesc,
  customerBookingStatusLabel,
  isPastUnmatched,
  personInitials,
} from './customer-display';

const now = new Date('2026-08-21T12:00:00Z');

describe('customer display helpers', () => {
  it('renders stable initials for missing avatar art', () => {
    expect(personInitials('Ada Lovelace')).toBe('AL');
    expect(personInitials('Prince')).toBe('P');
    expect(personInitials(null)).toBe('UA');
  });

  it('separates expired unmatched requests from active bookings', () => {
    expect(isPastUnmatched('unmatched', '2026-08-20T10:00:00Z', now)).toBe(true);
    expect(bookingBelongsToTab('active', 'unmatched', '2026-08-20T10:00:00Z', now)).toBe(false);
    expect(bookingBelongsToTab('cancelled', 'unmatched', '2026-08-20T10:00:00Z', now)).toBe(true);
    expect(customerBookingStatusLabel('unmatched', '2026-08-20T10:00:00Z', now)).toBe('Not matched');
    expect(customerBookingStatusLabel('unmatched', '2026-08-22T10:00:00Z', now)).toBe('Finding a professional');
  });
});


describe('chef booking list helpers', () => {
  it('maps every chef status to exactly one tab', () => {
    const all = Object.values(CHEF_TAB_STATUSES).flat();
    expect(all.sort()).toEqual(['cancelled', 'completed', 'confirmed', 'quoted', 'requested']);
  });

  it('labels chef statuses in customer language', () => {
    expect(chefStatusDisplay('quoted').label).toBe('Quote ready');
    expect(chefStatusDisplay('weird').label).toBe('weird');
  });

  it('sorts mixed rows newest first', () => {
    const rows = [
      { id: 'a', sortAt: '2026-11-01T10:00:00Z' },
      { id: 'b', sortAt: '2026-12-01' },
      { id: 'c', sortAt: '2026-11-15T09:00:00Z' },
    ];
    expect(sortByDateDesc(rows).map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });
});
