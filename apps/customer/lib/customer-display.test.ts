import { describe, expect, it } from 'vitest';
import {
  bookingBelongsToTab,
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

