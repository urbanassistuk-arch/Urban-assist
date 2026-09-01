import { redirect } from 'next/navigation';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { OWN_PROFILE_COLUMNS } from '@urban-assist/db';
import { Dashboard } from './dashboard';
import { buildWeeklyEarnings, weeklyWindow } from '../../lib/weekly-earnings';
import { commissionResolver, loadCommissionTable } from '../../lib/provider-data';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const now = new Date();
  const { start: weekStart, end: weekEnd } = weeklyWindow(now);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  // All seven queries are independent — one parallel round instead of a
  // sequential waterfall (matters: the DB is a long network hop away).
  const [
    { data: profile },
    { data: services },
    { data: jobsToday },
    { data: rawOffer },
    commissionTable,
    { data: completedBookings },
    { data: terminalBookings },
  ] = await Promise.all([
    db.from('profiles').select(OWN_PROFILE_COLUMNS).eq('id', user.id).single(),
    db.from('provider_services').select('id, title').eq('provider_id', user.id),
    db
      .from('bookings')
      .select('id, short_code, scheduled_at, status, price_pence, total_pence, category:service_categories(name), address:addresses(line1,postcode)')
      .eq('provider_id', user.id)
      .gte('scheduled_at', today.toISOString())
      .lt('scheduled_at', tomorrow.toISOString())
      .order('scheduled_at'),
    db
      .from('booking_offers')
      .select('id, booking_id, responds_by, booking:bookings(id,short_code,scheduled_at,total_pence,price_pence,category_id,category:service_categories(name),address:addresses(line1,postcode,lat,lng))')
      .eq('provider_id', user.id)
      .eq('status', 'pending')
      .order('offered_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Commission is resolved server-side (the rules table is service-role only).
    // The table itself is platform-wide config, so it can be handed to the client
    // for offers that arrive later over the realtime channel.
    loadCommissionTable(createServiceRole()),
    db
      .from('bookings')
      .select('completed_at, price_pence')
      .eq('provider_id', user.id)
      .eq('status', 'completed')
      .gte('completed_at', weekStart.toISOString())
      .lt('completed_at', weekEnd.toISOString()),
    db
      .from('bookings')
      .select('status, completed_at, cancelled_at')
      .eq('provider_id', user.id)
      .in('status', ['completed', 'cancelled'])
      .not('matched_at', 'is', null)
      .or(
        `completed_at.gte.${thirtyDaysAgo.toISOString()},cancelled_at.gte.${thirtyDaysAgo.toISOString()}`,
      ),
  ]);
  const commissionFor = commissionResolver(commissionTable);
  const openOffer = rawOffer
    ? { ...rawOffer, commission_bps: commissionFor((rawOffer as any).booking?.category_id) }
    : null;
  const completedCount = (terminalBookings ?? []).filter(
    (booking) => booking.status === 'completed' && booking.completed_at,
  ).length;
  const cancelledCount = (terminalBookings ?? []).filter(
    (booking) => booking.status === 'cancelled' && booking.cancelled_at,
  ).length;
  const completionDenominator = completedCount + cancelledCount;

  return (
    <Dashboard
      profile={profile}
      jobsToday={jobsToday ?? []}
      openOffer={openOffer}
      commissionTable={commissionTable}
      servicesCount={services?.length ?? 0}
      weeklyEarnings={buildWeeklyEarnings(completedBookings ?? [], now)}
      completionRate={
        completionDenominator === 0
          ? null
          : Math.round((completedCount / completionDenominator) * 100)
      }
    />
  );
}
