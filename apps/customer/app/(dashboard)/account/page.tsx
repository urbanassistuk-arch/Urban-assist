import { redirect } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { OWN_PROFILE_COLUMNS } from '@urban-assist/db/browser';
import type { Json } from '@urban-assist/db';
import { AccountClient, type AccountPromo } from './account-client';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const db = await getSupabaseServer();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect('/login');

  const now = new Date().toISOString();
  const [profileResult, promoResult, bookingResult, walletResult] = await Promise.all([
    // Service role for the own-row read: the account page edits email, and
    // email is out of the authenticated column grant (#98). Session validated
    // above; the query is pinned to user.id. Explicit columns — select('*')
    // would bypass the profiles column grant via service role.
    // phone + email are outside the authenticated grant (any customer could read
    // every provider's) — the own-account render reads them as service role.
    createServiceRole().from('profiles').select(`${OWN_PROFILE_COLUMNS}, phone, email`).eq('id', user.id).single(),
    // Service role: authenticated can no longer enumerate promo_codes (PR1 —
    // it only sees codes it has redeemed). Explicit columns, same as above.
    (createServiceRole() as any)
      .from('promo_codes')
      .select('id,code,discount_type,discount_value,expires_at,max_redemptions,redemption_count,is_active,starts_at')
      .eq('is_active', true),
    db
      .from('bookings')
      .select('promo_code_id,promo:promo_codes(id,code,discount_type,discount_value,expires_at)')
      .eq('customer_id', user.id)
      .not('promo_code_id', 'is', null),
    db.rpc('wallet_balance', { p_profile_id: user.id }),
  ]);

  const redeemed = new Map<string, AccountPromo>();
  for (const booking of bookingResult.data ?? []) {
    const promo = Array.isArray(booking.promo) ? booking.promo[0] : booking.promo;
    if (!promo) continue;
    redeemed.set(promo.id, { ...promo, status: 'redeemed' });
  }
  const available: AccountPromo[] = ((promoResult.data ?? []) as any[])
    .filter(
      (promo) =>
        !redeemed.has(promo.id) &&
        (!promo.starts_at || promo.starts_at <= now) &&
        (!promo.expires_at || promo.expires_at > now) &&
        (promo.max_redemptions == null || promo.redemption_count < promo.max_redemptions),
    )
    .map(({ max_redemptions: _max, redemption_count: _count, is_active: _active, starts_at: _starts, ...promo }) => ({
      ...promo,
      status: 'available' as const,
    }));

  return (
    <AccountClient
      initialNotificationPrefs={notificationPrefs(profileResult.data?.notification_prefs)}
      profile={profileResult.data ?? null}
      promos={[...redeemed.values(), ...available]}
      walletBalancePence={walletResult.data ?? 0}
    />
  );
}

function notificationPrefs(value: Json | undefined): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
  );
}
