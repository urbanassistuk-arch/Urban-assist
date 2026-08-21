import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { ReferralClient } from './referral-client';
import { pence } from '@urban-assist/utils';
import { getOrCreateReferralCode } from '../../../lib/referrals';

export const dynamic = 'force-dynamic';

export default async function ReferralDashboardPage() {
  const db = await getSupabaseServer();

  // 1. Authenticate user
  const {
    data: { user: authUser },
  } = await db.auth.getUser();
  if (!authUser) {
    redirect('/login');
  }

  // 2. Resolve the code directly from the authenticated server context.
  const referralCode = await getOrCreateReferralCode(authUser.id);

  // 3. Fetch referral history ledger
  const { data: history } = await db
    .from('referrals')
    .select('*, friend:profiles!referrals_redeemed_by_fkey(full_name, email)')
    .eq('owner_id', authUser.id)
    .not('redeemed_by', 'is', null);

  const formattedHistory = (history || []).map((row: any) => {
    return {
      id: row.id,
      email: row.friend?.email || 'Invited Friend',
      name: row.friend?.full_name || 'Invited Friend',
      status: (row.credited_at ? 'Booked' : 'Pending') as 'Booked' | 'Pending',
      reward: row.credited_at ? `+ ${pence(row.credit_pence)}` : '—',
    };
  });

  return <ReferralClient referralCode={referralCode} history={formattedHistory} />;
}
