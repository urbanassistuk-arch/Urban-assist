'use server';

// Chef request workflow (wireframe S6). All writes go through the service
// role: chef_bookings column grants limit authenticated updates to
// (status, notes) — the customer accept path — so the admin's quote fields
// are unreachable from a session client by design. requireAdminPermission
// (session + aal2 + role) gates every intent before the service role is used.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServiceRole } from '@urban-assist/db/server';
import { requireAdminPermission } from '@/lib/admin-auth';

type Intent = 'save' | 'send_quote' | 'confirm' | 'complete' | 'cancel';

function parsePounds(raw: string): number | null | 'invalid' {
  if (raw.trim() === '') return null;
  const pounds = Number(raw);
  if (!Number.isFinite(pounds) || pounds <= 0 || pounds > 100000) return 'invalid';
  return Math.round(pounds * 100);
}

const UpdateChefRequestSchema = z.object({
  id: z.string().uuid(),
  intent: z.enum(['save', 'send_quote', 'confirm', 'complete', 'cancel']).catch('save'),
  quoted_pounds: z.string().max(32),
  payout_pounds: z.string().max(32),
  quote_summary: z.string().trim().max(5000),
  assigned_chef: z.string().trim().max(5000),
  admin_notes: z.string().trim().max(5000),
});

export async function updateChefRequest(formData: FormData) {
  await requireAdminPermission('can_manage_bookings');

  const raw = {
    id: String(formData.get('id') ?? ''),
    intent: String(formData.get('intent') ?? 'save'),
    quoted_pounds: String(formData.get('quoted_pounds') ?? ''),
    payout_pounds: String(formData.get('payout_pounds') ?? ''),
    quote_summary: String(formData.get('quote_summary') ?? ''),
    assigned_chef: String(formData.get('assigned_chef') ?? ''),
    admin_notes: String(formData.get('admin_notes') ?? ''),
  };
  const parsed = UpdateChefRequestSchema.safeParse(raw);
  if (!parsed.success) {
    if (parsed.error.flatten().fieldErrors.id) redirect('/chef-requests');
    const moneyBad = parsed.error.issues.some(
      (issue) => issue.path[0] === 'quoted_pounds' || issue.path[0] === 'payout_pounds',
    );
    redirect(`/chef-requests/${raw.id}?error=${moneyBad ? 'invalid_price' : 'invalid'}`);
  }
  const id = parsed.data.id;
  const intent: Intent = parsed.data.intent;

  const quoted = parsePounds(parsed.data.quoted_pounds);
  const payout = parsePounds(parsed.data.payout_pounds);
  if (quoted === 'invalid' || payout === 'invalid') {
    redirect(`/chef-requests/${id}?error=invalid_price`);
  }

  const update: Record<string, unknown> = {
    quoted_price_pence: quoted,
    chef_payout_pence: payout,
    quote_summary: parsed.data.quote_summary || null,
    assigned_chef: parsed.data.assigned_chef || null,
    admin_notes: parsed.data.admin_notes || null,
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
