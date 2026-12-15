import { describe, expect, it } from 'vitest';
import { getOwnProfile } from './profile-columns';

const PUBLIC_ROW = { id: 'p1', role: 'provider', full_name: 'Sam' };
const PRIVATE_ROW = { id: 'p1', stripe_account_id: 'acct_1', is_blocked: false, kyc_decided_at: null, notification_prefs: { sms: true }, bg_consent: true, last_seen_at: null };

function db(rpc: { data: unknown; error: unknown }) {
  const selects: string[] = [];
  const client = {
    selects,
    from: () => {
      let cols = '';
      const chain: any = {
        select: (c: string) => ((cols = c), selects.push(c), chain),
        eq: () => chain,
        single: async () => ({ data: PUBLIC_ROW, error: null }),
        maybeSingle: async () => ({ data: cols.includes('stripe_account_id') ? PRIVATE_ROW : null, error: null }),
      };
      return chain;
    },
    rpc: () => ({ maybeSingle: async () => rpc }),
  };
  return client as any;
}

describe('getOwnProfile', () => {
  it('merges private fields from my_profile_private()', async () => {
    const c = db({ data: PRIVATE_ROW, error: null });
    const { data } = await getOwnProfile(c, 'p1');
    expect(data.stripe_account_id).toBe('acct_1');
    expect(data.full_name).toBe('Sam');
    expect(c.selects.some((s: string) => s.includes('stripe_account_id'))).toBe(false);
  });

  it('falls back to a direct read while the RPC is not deployed yet', async () => {
    const c = db({ data: null, error: { code: 'PGRST202' } });
    const { data } = await getOwnProfile(c, 'p1');
    expect(data.stripe_account_id).toBe('acct_1');
    expect(data.notification_prefs).toEqual({ sms: true });
  });

  it('never merges another account\'s private row', async () => {
    const c = db({ data: { ...PRIVATE_ROW, id: 'someone-else' }, error: null });
    const { data } = await getOwnProfile(c, 'p1');
    expect(data.stripe_account_id).toBeNull();
  });
});
