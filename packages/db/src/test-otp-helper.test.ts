import { describe, expect, it } from 'vitest';
import { signInWithTestOtp, TEST_OTP } from '../../../test-support/local-supabase';

// Pure check of the shared sign-in helper every *.db.test.ts suite now uses. No stack
// needed: a scripted client stands in for GoTrue, and sleep is captured instead of waited.

type Res = { error: { message: string } | null };
const ok: Res = { error: null };
const throttled = (n: number): Res => ({
  error: { message: `For security purposes, you can only request this after ${n} seconds.` },
});

function client(sendScript: Res[], verifyScript: Res[] = [ok]) {
  const calls = { send: [] as string[], verify: [] as string[] };
  return {
    calls,
    auth: {
      signInWithOtp: async ({ phone }: { phone: string }) => {
        calls.send.push(phone);
        return sendScript.shift() ?? ok;
      },
      verifyOtp: async ({ phone, token }: { phone: string; token: string; type: 'sms' }) => {
        calls.verify.push(`${phone}:${token}`);
        return verifyScript.shift() ?? ok;
      },
    },
  };
}

describe('signInWithTestOtp', () => {
  it('waits out the server-stated interval, then verifies once with the fixed OTP', async () => {
    const slept: number[] = [];
    const c = client([throttled(3), ok]);
    await signInWithTestOtp(c, '447700900001', { sleep: async (ms) => void slept.push(ms) });
    expect(c.calls.send).toEqual(['447700900001', '447700900001']);
    expect(slept).toHaveLength(1);
    expect(slept[0]).toBeGreaterThanOrEqual(4_000);
    expect(slept[0]).toBeLessThan(4_400);
    expect(c.calls.verify).toEqual([`447700900001:${TEST_OTP}`]);
  });

  it('rethrows a non-throttle error immediately without sleeping or verifying', async () => {
    const slept: number[] = [];
    const c = client([{ error: { message: 'Signups not allowed for otp' } }]);
    await expect(
      signInWithTestOtp(c, '447700900001', { sleep: async (ms) => void slept.push(ms) }),
    ).rejects.toMatchObject({ message: 'Signups not allowed for otp' });
    expect(c.calls.send).toHaveLength(1);
    expect(slept).toEqual([]);
    expect(c.calls.verify).toEqual([]);
  });

  it('gives up after the attempt budget with the last throttle error', async () => {
    const c = client([throttled(5), throttled(5), throttled(5)]);
    await expect(
      signInWithTestOtp(c, '447700900001', { attempts: 3, sleep: async () => {} }),
    ).rejects.toMatchObject({ message: expect.stringContaining('after 5 seconds') });
    expect(c.calls.send).toHaveLength(3);
    expect(c.calls.verify).toEqual([]);
  });

  it('also retries a throttled verify instead of failing the suite', async () => {
    const c = client([ok], [{ error: { message: 'Request rate limit reached' } }, ok]);
    await signInWithTestOtp(c, '+447700900002', { sleep: async () => {} });
    expect(c.calls.verify).toHaveLength(2);
  });
});
