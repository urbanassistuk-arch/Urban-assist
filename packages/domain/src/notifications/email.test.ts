import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock('@urban-assist/integrations/resend', () => ({ sendEmail }));

import { emailBookingAssigned, emailSupportTicket } from './email';

const BOOKING = {
  short_code: 'AB12CD34',
  scheduled_at: '2026-10-01T09:00:00.000Z',
  total_pence: 4500,
  payment_method: 'cash',
  customer_id: 'cust-1',
  provider_id: 'prov-1',
  service_categories: { name: 'Deep clean' },
};

/** Minimal stub of the two supabase-js chains email.ts actually uses. */
function stubDb(opts: { booking?: unknown; people?: unknown[]; raiser?: unknown }) {
  return {
    from(table: string) {
      if (table === 'bookings') {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: opts.booking ?? null }) }),
          }),
        };
      }
      return {
        select: () => ({
          in: async () => ({ data: opts.people ?? [] }),
          eq: () => ({ maybeSingle: async () => ({ data: opts.raiser ?? null }) }),
        }),
      };
    },
  } as any;
}

beforeEach(() => {
  sendEmail.mockReset();
  sendEmail.mockResolvedValue({ ok: true, id: 'msg_1' });
});

afterEach(() => {
  delete process.env.SUPPORT_EMAIL_TO;
});

describe('emailBookingAssigned', () => {
  it('sends one email per party that has an address', async () => {
    await emailBookingAssigned(
      stubDb({
        booking: BOOKING,
        people: [
          { id: 'cust-1', email: 'c@example.com', full_name: 'Cara' },
          { id: 'prov-1', email: 'p@example.com', full_name: 'Pat' },
        ],
      }),
      'booking-1',
    );

    expect(sendEmail).toHaveBeenCalledTimes(2);
    const [customerCall, providerCall] = sendEmail.mock.calls.map((c) => c[0]);
    expect(customerCall.to).toBe('c@example.com');
    expect(customerCall.subject).toContain('#AB12CD34');
    // The customer is told who is coming and what they pay, in the shared format.
    expect(customerCall.text).toContain('Your pro: Pat');
    expect(customerCall.text).toContain('Total: £45.00');
    expect(customerCall.text).toContain('Payment method: Cash on completion');
    expect(providerCall.to).toBe('p@example.com');
    expect(providerCall.text).toContain('Customer pays: £45.00');
  });

  it('skips a party with no email instead of failing the other', async () => {
    await emailBookingAssigned(
      stubDb({
        booking: BOOKING,
        people: [
          { id: 'cust-1', email: null, full_name: 'Cara' },
          { id: 'prov-1', email: 'p@example.com', full_name: 'Pat' },
        ],
      }),
      'booking-1',
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe('p@example.com');
  });

  it('sends nothing for an unassigned or missing booking', async () => {
    await emailBookingAssigned(stubDb({ booking: { ...BOOKING, provider_id: null } }), 'b');
    await emailBookingAssigned(stubDb({ booking: null }), 'b');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('never throws when the lookup fails', async () => {
    const exploding = {
      from: () => {
        throw new Error('db down');
      },
    } as any;
    await expect(emailBookingAssigned(exploding, 'b')).resolves.toBeUndefined();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('escapes user-controlled text in the HTML body', async () => {
    await emailBookingAssigned(
      stubDb({
        booking: { ...BOOKING, service_categories: { name: '<script>x</script>' } },
        people: [{ id: 'cust-1', email: 'c@example.com', full_name: 'Cara' }],
      }),
      'booking-1',
    );
    expect(sendEmail.mock.calls[0][0].html).not.toContain('<script>');
    expect(sendEmail.mock.calls[0][0].html).toContain('&lt;script&gt;');
  });
});

describe('emailSupportTicket', () => {
  const ticket = { id: 'ticket-abcdef12', category: 'billing', description: 'Charged twice' };

  it('is a no-op with no ops inbox configured', async () => {
    await emailSupportTicket(stubDb({}), ticket, 'user-1');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('sends to the ops inbox and replies to the raiser', async () => {
    process.env.SUPPORT_EMAIL_TO = 'ops@example.com';
    await emailSupportTicket(
      stubDb({ raiser: { email: 'r@example.com', full_name: 'Rae', role: 'customer' } }),
      ticket,
      'user-1',
    );

    const sent = sendEmail.mock.calls[0][0];
    expect(sent.to).toBe('ops@example.com');
    expect(sent.replyTo).toBe('r@example.com');
    expect(sent.text).toContain('Raised by: Rae');
    expect(sent.text).toContain('Description: Charged twice');
  });

  it('still notifies ops when the raiser profile cannot be read', async () => {
    process.env.SUPPORT_EMAIL_TO = 'ops@example.com';
    await emailSupportTicket(stubDb({ raiser: null }), ticket, 'user-1');
    const sent = sendEmail.mock.calls[0][0];
    expect(sent.replyTo).toBeUndefined();
    expect(sent.text).toContain('Raised by: Unknown user');
  });
});
