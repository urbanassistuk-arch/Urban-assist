import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadAccount } from '../../../lib/provider-data';
import { AccountClient } from './account-client';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const { profile, reviews, tickets } = await loadAccount(db, user.id);

  return (
    <AccountClient
      // Only what the page reads: the whole auth object carries far more than
      // needs to cross the server/client boundary.
      user={{ id: user.id, email: user.email }}
      profile={profile}
      reviews={reviews as any}
      tickets={tickets}
    />
  );
}
