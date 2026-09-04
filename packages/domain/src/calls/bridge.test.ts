import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  phoneDigits,
  resolveCallTarget,
  twimlDial,
  twimlSay,
  verifyTwilioSignature,
} from './bridge';

describe('verifyTwilioSignature', () => {
  // The worked example from Twilio's "Validating requests" docs.
  const token = '12345';
  const url = 'https://mycompany.com/myapp.php?foo=1&bar=2';
  const params = {
    CallSid: 'CA1234567890ABCDE',
    Caller: '+12349013030',
    Digits: '1234',
    From: '+12349013030',
    To: '+18005551212',
  };

  it('accepts the documented signature and rejects a tampered one', () => {
    expect(verifyTwilioSignature(token, url, params, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=')).toBe(true);
    expect(verifyTwilioSignature(token, url, { ...params, Digits: '0000' }, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=')).toBe(false);
    expect(verifyTwilioSignature(token, url, params, null)).toBe(false);
    expect(verifyTwilioSignature('wrong', url, params, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=')).toBe(false);
  });
});

describe('twiml', () => {
  it('dials with the bridge as caller id and escapes XML', () => {
    expect(twimlDial('+447700900001', '+442071234567')).toContain(
      '<Dial callerId="+442071234567" timeout="25"><Number>+447700900001</Number></Dial>',
    );
    expect(twimlSay('No <live> booking & "quotes"')).toContain(
      'No &lt;live&gt; booking &amp; &quot;quotes&quot;',
    );
  });
});

describe('resolveCallTarget', () => {
  const CUSTOMER = 'cust-1';
  const PROVIDER = 'prov-1';

  function admin(opts: { caller?: string | null; booking?: object | null; counterpartPhone?: string | null }) {
    const chain = (result: unknown) => {
      const c: any = {};
      for (const m of ['select', 'in', 'eq', 'or', 'not', 'order', 'limit']) c[m] = vi.fn(() => c);
      c.maybeSingle = vi.fn(() => Promise.resolve({ data: result, error: null }));
      return c;
    };
    let profileCalls = 0;
    const tables: Record<string, () => any> = {
      profiles: () => {
        profileCalls += 1;
        return profileCalls === 1
          ? chain(opts.caller === null ? null : { id: opts.caller ?? CUSTOMER })
          : chain(opts.counterpartPhone === null ? null : { phone: opts.counterpartPhone ?? '+447700900001' });
      },
      bookings: () =>
        chain(
          opts.booking === null
            ? null
            : opts.booking ?? { id: 'b-1', customer_id: CUSTOMER, provider_id: PROVIDER, scheduled_at: 'x' },
        ),
    };
    return { from: vi.fn((t: string) => tables[t]()) } as unknown as SupabaseClient;
  }

  it('connects a customer to the provider on their live booking', async () => {
    const r = await resolveCallTarget(admin({}), '+447700900003');
    expect(r).toEqual({ kind: 'dial', target: '+447700900001', bookingId: 'b-1' });
  });

  it('connects a provider back to the customer', async () => {
    const r = await resolveCallTarget(
      admin({ caller: PROVIDER, counterpartPhone: '447700900003' }),
      '+447700900001',
    );
    expect(r).toEqual({ kind: 'dial', target: '+447700900003', bookingId: 'b-1' });
  });

  it('refuses unknown callers, callers with no live booking, and missing numbers', async () => {
    expect(await resolveCallTarget(admin({ caller: null }), '+447000000000')).toEqual({ kind: 'no_profile' });
    expect(await resolveCallTarget(admin({ booking: null }), '+447700900003')).toEqual({ kind: 'no_active_booking' });
    expect(await resolveCallTarget(admin({ counterpartPhone: null }), '+447700900003')).toEqual({ kind: 'no_counterpart' });
    expect(await resolveCallTarget(admin({}), 'anonymous')).toEqual({ kind: 'no_profile' });
  });

  it('normalises both stored phone formats', () => {
    expect(phoneDigits('+44 7700 900003')).toBe('447700900003');
    expect(phoneDigits('447700900003')).toBe('447700900003');
  });
});
