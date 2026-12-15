import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { getOwnProfile } from '@urban-assist/db';
import { SettingsView } from './settings-view';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { count: deviceCount }] = await Promise.all([
    getOwnProfile(db, user.id),
    db
      .from('fcm_tokens')
      .select('token', { count: 'exact', head: true })
      .eq('profile_id', user.id),
  ]);

  return (
    <SettingsView
      hasStripe={!!profile?.stripe_account_id}
      travelRadius={profile?.travel_radius_miles ?? null}
      deviceCount={deviceCount ?? 0}
    />
  );
}
