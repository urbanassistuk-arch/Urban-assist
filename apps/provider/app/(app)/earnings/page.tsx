import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadEarnings } from '../../../lib/provider-data';
import { EarningsClient } from './earnings-client';

export const dynamic = 'force-dynamic';

export default async function EarningsPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const { profile, transactions } = await loadEarnings(db, user.id);

  return <EarningsClient profile={profile} transactions={transactions} />;
}
