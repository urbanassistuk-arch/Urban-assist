import { notFound, redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { BookingDetail } from './booking-detail';

export const dynamic = 'force-dynamic';

export default async function BookingPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const db = await getSupabaseServer();
  const { data: booking } = await db
    .from('bookings')
    .select(
      '*, category:service_categories(name,slug), address:addresses(*), provider:profiles!bookings_provider_id_fkey(id,full_name,avatar_url,rating_avg), items:booking_items(name, price_pence, duration_mins, variant_id, addons)',
    )
    .eq('id', params.id)
    .single();
  if (!booking) return notFound();
  const { data: payment } = await db
    .from('payments')
    .select('*')
    .eq('booking_id', params.id)
    .single();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    redirect('/login');
  }
  const { data: existingReview } = await db
    .from('reviews')
    .select('id')
    .eq('booking_id', params.id)
    .eq('author_id', user.id)
    .maybeSingle();
  const { data: startCode } = await db
    .from('booking_start_codes')
    .select('code')
    .eq('booking_id', params.id)
    .maybeSingle();
  return (
    <BookingDetail
      booking={booking as any}
      payment={payment as any}
      hasReview={!!existingReview}
      startCode={startCode?.code ?? null}
      // Masked bridge number: calls route through Twilio to whoever is on the live
      // booking, so the provider's own number never reaches the page.
      callNumber={process.env.NEXT_PUBLIC_CALL_BRIDGE_NUMBER ?? null}
    />
  );
}
