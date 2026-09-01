import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadNotifications } from '../../../lib/provider-data';
import { NotificationsClient } from './notifications-client';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const notifications = await loadNotifications(db, user.id);

  return <NotificationsClient initialNotifications={notifications} userId={user.id} />;
}
