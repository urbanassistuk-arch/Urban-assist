import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

vi.mock('@urban-assist/domain/matching', () => ({ sendNextOffer: vi.fn() }));
vi.mock('@urban-assist/domain/analytics', () => ({ track: vi.fn() }));
vi.mock('@urban-assist/integrations/firebase', () => ({
  appendBookingStatus: vi.fn(),
}));
vi.mock('@urban-assist/integrations/stripe', () => ({
  createBookingIntent: vi.fn(),
  refundPaymentIntent: vi.fn(),
  stripeConfigured: vi.fn(() => false),
}));

import { retryMatching } from './booking-service';
import { sendNextOffer } from '@urban-assist/domain/matching';
import { appendBookingStatus } from '@urban-assist/integrations/firebase';

const CUSTOMER_ID = 'cust-1';
const BOOKING_ID = 'b-1';

function makeOffersClient() {
  const client: any = {};
  client.delete = vi.fn(() => client);
  client.eq = vi.fn(() => Promise.resolve({ error: null }));
  return client;
}

function makeBookingsClient(bookingResult: unknown, updateResult: unknown) {
  const client: any = {};
  client.select = vi.fn(() => client);
  client.update = vi.fn(() => client);
  client.eq = vi.fn(() => client);
  client.in = vi.fn(() => client);
  client.single = vi.fn(() => Promise.resolve(bookingResult));
  client.maybeSingle = vi.fn(() => Promise.resolve(updateResult));
  return client;
}

function makeAdmin(booking: unknown, status: string, updateResult?: unknown) {
  const bookings = makeBookingsClient(
    booking ?? { data: { id: BOOKING_ID, customer_id: CUSTOMER_ID, status }, error: null },
    updateResult ?? { data: { id: BOOKING_ID }, error: null },
  );
  const offers = makeOffersClient();
  const admin = {
    from: vi.fn((table: string) => (table === 'bookings' ? bookings : offers)),
  };
  return { admin: admin as unknown as SupabaseClient, bookings, offers };
}

describe('retryMatching state allowlist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requeues an unmatched booking through the guarded update', async () => {
    const { admin, bookings, offers } = makeAdmin(null, 'unmatched');
    await retryMatching({} as SupabaseClient, admin, {
      bookingId: BOOKING_ID,
      userId: CUSTOMER_ID,
    });

    expect(bookings.select).toHaveBeenCalledWith('id, customer_id, status');
    expect(offers.delete).toHaveBeenCalled();
    expect(bookings.update).toHaveBeenCalledWith({
      status: 'pending_match',
      provider_id: null,
      matched_at: null,
    });
    expect(bookings.in).toHaveBeenCalledWith('status', ['unmatched']);
    expect(bookings.maybeSingle).toHaveBeenCalled();
    expect(appendBookingStatus).toHaveBeenCalledTimes(1);
    expect(sendNextOffer).toHaveBeenCalledWith(admin, BOOKING_ID);
  });

  it.each(['completed', 'in_progress', 'assigned', 'cancelled', 'pending_match', 'disputed'])(
    'refuses to requeue a %s booking',
    async (status) => {
      const { admin, bookings } = makeAdmin(null, status);
      await expect(
        retryMatching({} as SupabaseClient, admin, {
          bookingId: BOOKING_ID,
          userId: CUSTOMER_ID,
        }),
      ).rejects.toThrow('not_retryable');

      expect(bookings.update).not.toHaveBeenCalled();
      expect(sendNextOffer).not.toHaveBeenCalled();
      expect(appendBookingStatus).not.toHaveBeenCalled();
    },
  );

  it('rejects a caller who does not own the booking', async () => {
    const { admin } = makeAdmin(null, 'unmatched');
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: 'stranger' }),
    ).rejects.toThrow('forbidden');
  });

  it('reports a missing booking', async () => {
    const { admin } = makeAdmin({ data: null, error: { message: 'no rows' } }, 'unmatched');
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('booking_not_found');
  });

  it('surfaces a concurrent state change between read and write', async () => {
    const { admin, offers } = makeAdmin(null, 'unmatched', { data: null, error: null });
    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('booking_update_conflict');
    expect(offers.delete).not.toHaveBeenCalled();
    expect(sendNextOffer).not.toHaveBeenCalled();
  });

  it('stops before dispatch when offer cleanup fails', async () => {
    const { admin, offers } = makeAdmin(null, 'unmatched');
    offers.eq.mockResolvedValueOnce({ error: { message: 'cleanup_failed' } });

    await expect(
      retryMatching({} as SupabaseClient, admin, { bookingId: BOOKING_ID, userId: CUSTOMER_ID }),
    ).rejects.toThrow('cleanup_failed');
    expect(sendNextOffer).not.toHaveBeenCalled();
    expect(appendBookingStatus).not.toHaveBeenCalled();
  });
});
