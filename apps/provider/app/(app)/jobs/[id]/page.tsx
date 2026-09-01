import { notFound, redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { loadJobDetail } from '../../../../lib/provider-data';
import { JobDetailClient } from './job-detail-client';

export const dynamic = 'force-dynamic';

export default async function JobDetailPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  // The loader filters on provider_id, so another provider's booking 404s here
  // rather than rendering and bouncing to / after hydration.
  const data = await loadJobDetail(db, id, user.id);
  if (!data) notFound();

  return (
    <JobDetailClient
      id={id}
      booking={data.booking}
      payment={data.payment}
      messages={data.messages as any}
      reviewed={data.reviewed}
    />
  );
}
