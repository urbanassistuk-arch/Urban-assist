import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadAccount } from '../../../lib/provider-data';
import { AccountClient } from './account-client';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const [{ profile, reviews, tickets }, { data: ownPhone }] = await Promise.all([
    loadAccount(db, user.id),
    // phone left the session grant (audit #9: any signed-in user could read every
    // provider's); the caller's OWN phone comes from this RPC.
    db.rpc('my_profile_phone'),
  ]);

  return (
    <AccountClient
      // Only what the page reads: the whole auth object carries far more than
      // needs to cross the server/client boundary.
      user={{ id: user.id, email: user.email }}
      profile={profile ? { ...profile, phone: (ownPhone as string | null) ?? null } : profile}
      reviews={reviews as any}
      tickets={tickets}
    />
  );
}
