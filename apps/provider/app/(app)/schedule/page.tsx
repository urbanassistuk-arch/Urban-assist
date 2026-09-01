import { redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadSchedule } from '../../../lib/provider-data';
import { ScheduleClient } from './schedule-client';

export const dynamic = 'force-dynamic';

export default async function SchedulePage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const { jobs, history, week, timeOff } = await loadSchedule(db, user.id);

  return (
    <ScheduleClient
      userId={user.id}
      jobs={jobs as any}
      history={history as any}
      week={week}
      timeOff={timeOff}
    />
  );
}
