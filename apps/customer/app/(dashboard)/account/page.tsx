import { redirect } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { OWN_PROFILE_COLUMNS } from '@urban-assist/db/browser';
import type { Json } from '@urban-assist/db';
import { AccountClient, type AccountPromo } from './account-client';
import { ACCOUNT_PROMO_SELECT, filterAvailableAccountPromos, type AccountPromoRow } from '../../../lib/account-promos';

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
    // it only sees codes it has redeemed). Only explicitly public codes are
    // surfaced on /account; targeted/VIP codes stay private until entered at checkout.
    (createServiceRole() as any)
      .from('promo_codes')
      .select(ACCOUNT_PROMO_SELECT)
      .eq('is_active', true)
      .eq('is_public', true),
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
  const available: AccountPromo[] = filterAvailableAccountPromos(
    (promoResult.data ?? []) as AccountPromoRow[],
    new Set(redeemed.keys()),
    now,
  );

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
