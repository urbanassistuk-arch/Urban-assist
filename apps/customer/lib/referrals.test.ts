import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getOrCreateReferralCode } from './referrals';

const h = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: () => ({ from: h.from }),
}));

describe('getOrCreateReferralCode', () => {
  beforeEach(() => {
    h.from.mockReset();
  });

  it("returns the customer's existing referral code", async () => {
    const select = vi.fn().mockReturnThis();
    const eq = vi.fn().mockReturnThis();
    const order = vi.fn().mockReturnThis();
    const limit = vi.fn().mockResolvedValue({ data: [{ code: 'URBAN-ABCDE' }], error: null });
    h.from.mockReturnValue({ select, eq, order, limit });

    await expect(getOrCreateReferralCode('customer-1')).resolves.toBe('URBAN-ABCDE');
    expect(h.from).toHaveBeenCalledWith('referrals');
    expect(eq).toHaveBeenCalledWith('owner_id', 'customer-1');
  });

  it('creates a code for a customer without one', async () => {
    const select = vi.fn().mockReturnThis();
    const eq = vi.fn().mockReturnThis();
    const limit = vi.fn().mockResolvedValue({ data: [], error: null });
    const insert = vi.fn().mockReturnThis();
    const insertedSelect = vi.fn().mockReturnThis();
    const single = vi.fn().mockResolvedValue({ data: { code: 'URBAN-FRESH' }, error: null });
    h.from
      .mockReturnValueOnce({ select, eq, limit })
      .mockReturnValueOnce({ insert, select: insertedSelect, single });

    await expect(getOrCreateReferralCode('customer-2')).resolves.toBe('URBAN-FRESH');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: 'customer-2' }));
  });
});
