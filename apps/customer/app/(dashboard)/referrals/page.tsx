import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { ReferralClient } from './referral-client';
import { pence } from '@urban-assist/utils';
import { getOrCreateReferralCode } from '../../../lib/referrals';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Refer a friend' };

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
  // The friend's email is theirs, not the referrer's to see: only a masked name
  // is rendered, so only the name is read.
  const { data: history } = await db
    .from('referrals')
    .select('id, credited_at, credit_pence, friend:profiles!referrals_redeemed_by_fkey(full_name)')
    .eq('owner_id', authUser.id)
    .not('redeemed_by', 'is', null);

  const maskName = (full: string | null | undefined) => {
    const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'Invited friend';
    if (parts.length === 1) return parts[0]!;
    return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`;
  };

  const formattedHistory = (history || []).map((row: any) => {
    return {
      id: row.id,
      name: maskName(row.friend?.full_name),
      status: (row.credited_at ? 'Booked' : 'Pending') as 'Booked' | 'Pending',
      reward: row.credited_at ? `+ ${pence(row.credit_pence)}` : '—',
    };
  });

  return <ReferralClient referralCode={referralCode} history={formattedHistory} />;
}
