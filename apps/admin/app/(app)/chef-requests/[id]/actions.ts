'use server';

// Chef request workflow (wireframe S6). All writes go through the service
// role: chef_bookings column grants limit authenticated updates to
// (status, notes) — the customer accept path — so the admin's quote fields
// are unreachable from a session client by design. requireAdminPermission
// (session + aal2 + role) gates every intent before the service role is used.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createServiceRole } from '@urban-assist/db/server';
import { requireAdminPermission } from '@/lib/admin-auth';

type Intent = 'save' | 'send_quote' | 'confirm' | 'complete' | 'cancel';

function parsePounds(raw: string): number | null | 'invalid' {
  if (raw.trim() === '') return null;
  const pounds = Number(raw);
  if (!Number.isFinite(pounds) || pounds <= 0 || pounds > 100000) return 'invalid';
  return Math.round(pounds * 100);
}

export async function updateChefRequest(formData: FormData) {
  await requireAdminPermission('can_manage_bookings');

  const id = String(formData.get('id') ?? '');
  const intent = String(formData.get('intent') ?? 'save') as Intent;
  if (!/^[0-9a-f-]{36}$/.test(id)) redirect('/chef-requests');

  const quoted = parsePounds(String(formData.get('quoted_pounds') ?? ''));
  const payout = parsePounds(String(formData.get('payout_pounds') ?? ''));
  if (quoted === 'invalid' || payout === 'invalid') {
    redirect(`/chef-requests/${id}?error=invalid_price`);
  }

  const update: Record<string, unknown> = {
    quoted_price_pence: quoted,
    chef_payout_pence: payout,
    quote_summary: String(formData.get('quote_summary') ?? '').trim() || null,
    assigned_chef: String(formData.get('assigned_chef') ?? '').trim() || null,
    admin_notes: String(formData.get('admin_notes') ?? '').trim() || null,
  };

  if (intent === 'send_quote') {
    if (quoted == null) redirect(`/chef-requests/${id}?error=needs_price`);
    update.status = 'quoted';
  } else if (intent === 'confirm') {
    if (quoted == null) redirect(`/chef-requests/${id}?error=needs_price`);
    update.status = 'confirmed';
  } else if (intent === 'complete') {
    update.status = 'completed';
  } else if (intent === 'cancel') {
    update.status = 'cancelled';
  }

  const { error } = await createServiceRole()
    .from('chef_bookings')
    .update(update)
    .eq('id', id);

  if (error) {
    const reason = error.message.includes('confirmed_requires_price') ? 'needs_price' : 'save_failed';
    redirect(`/chef-requests/${id}?error=${reason}`);
  }

  revalidatePath('/chef-requests');
  redirect(`/chef-requests/${id}?saved=1`);
}
