'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getSupabaseServer } from '@urban-assist/db/server';
import { requireAdminPermission } from '@/lib/admin-auth';
import { STATUSES } from '../labels';

// One save updates status, quote and notes together. The update runs on the
// session client so the chef_enquiries admin RLS policy (manage_bookings) is
// enforced in the database, on top of the aal2 + role check here.
export async function updateChefEnquiry(formData: FormData) {
  await requireAdminPermission('can_manage_bookings');

  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const quoted = String(formData.get('quoted_pounds') ?? '').trim();
  const adminNotes = String(formData.get('admin_notes') ?? '').trim();

  if (!/^[0-9a-f-]{36}$/.test(id) || !STATUSES.includes(status)) {
    redirect(`/chef-enquiries/${id}?error=invalid`);
  }

  // Pounds in the UI, pence in the DB. Empty clears the quote (the DB
  // constraint then blocks confirmed/completed without a price).
  let quotedPence: number | null = null;
  if (quoted !== '') {
    const pounds = Number(quoted);
    if (!Number.isFinite(pounds) || pounds <= 0 || pounds > 100000) {
      redirect(`/chef-enquiries/${id}?error=invalid_price`);
    }
    quotedPence = Math.round(pounds * 100);
  }

  const db = await getSupabaseServer();
  const { error } = await db
    .from('chef_enquiries')
    .update({
      status,
      quoted_price_pence: quotedPence,
      admin_notes: adminNotes || null,
    })
    .eq('id', id);

  if (error) {
    // chef_enquiries_confirmed_requires_price surfaces here
    const reason = error.message.includes('confirmed_requires_price') ? 'needs_price' : 'save_failed';
    redirect(`/chef-enquiries/${id}?error=${reason}`);
  }

  revalidatePath('/chef-enquiries');
  redirect(`/chef-enquiries/${id}?saved=1`);
}
