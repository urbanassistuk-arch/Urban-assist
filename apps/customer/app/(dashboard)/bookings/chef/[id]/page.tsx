// Chef booking status (wireframe S4): server shell fetches the customer's own
// row (RLS-scoped, explicit columns — payout/admin notes are column-revoked),
// the client keeps it live via realtime so the quote appears without refresh.
import { notFound, redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { CHEF_CUSTOMER_COLUMNS } from '@/lib/chef';
import { ChefBookingClient } from './chef-booking-client';

export const dynamic = 'force-dynamic';

export default async function ChefBookingPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: booking }, { data: review }] = await Promise.all([
    db.from('chef_bookings').select(CHEF_CUSTOMER_COLUMNS).eq('id', id).maybeSingle(),
    db.from('chef_reviews').select('rating, comment').eq('chef_booking_id', id).maybeSingle(),
  ]);

  if (!booking) notFound();

  return <ChefBookingClient initial={booking} initialReview={review ?? null} />;
}
