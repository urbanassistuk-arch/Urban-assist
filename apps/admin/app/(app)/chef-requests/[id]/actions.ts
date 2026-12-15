'use server';

// Chef request workflow (wireframe S6). All writes go through the service
// role: chef_bookings column grants limit authenticated updates to
// (status, notes) — the customer accept path — so the admin's quote fields
// are unreachable from a session client by design. requireAdminPermission
// (session + aal2 + role) gates every intent before the service role is used.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { createServiceRole } from '@urban-assist/db/server';
import { emailChefQuote } from '@urban-assist/domain/notifications';
import { requireAdminPermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import { TRANSITIONS } from '@/lib/chef-transitions';
import { customerAppUrl } from '@/lib/customer-app-url';

type Intent = 'save' | 'send_quote' | 'confirm' | 'complete' | 'cancel' | 'reopen' | 'requote';

function parsePounds(raw: string): number | null | 'invalid' {
  if (raw.trim() === '') return null;
  const pounds = Number(raw);
  if (!Number.isFinite(pounds) || pounds <= 0 || pounds > 100000) return 'invalid';
  return Math.round(pounds * 100);
}

const UpdateChefRequestSchema = z.object({
  id: z.string().uuid(),
  // No .catch('save'): a silent fallback is what hid the dropped-submitter
  // bug below. An unknown intent is now a visible error.
  intent: z.enum(['save', 'send_quote', 'confirm', 'complete', 'cancel', 'reopen', 'requote']),
  quoted_pounds: z.string().max(32),
  payout_pounds: z.string().max(32),
  quote_summary: z.string().trim().max(5000),
  assigned_chef: z.string().trim().max(5000),
  admin_notes: z.string().trim().max(5000),
});

// Next.js drops the submitter's name/value when invoking a form `action`, so
// every button writes its intent into the hidden `intent` input on click
// (setFormIntent in quote-client.tsx) and this single action reads it.
export async function updateChefRequest(formData: FormData) {
  const { user } = await requireAdminPermission('can_manage_bookings');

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
  if (quoted != null && payout != null && payout > quoted) {
    redirect(`/chef-requests/${id}?error=negative_margin`);
  }

  // complete/cancel/reopen only move status (plus the notes field they sit
  // beside). Writing the money fields from those buttons let a stale tab
  // silently revert a price a colleague had just changed.
  const statusOnly = intent === 'complete' || intent === 'cancel' || intent === 'reopen';
  const update: Record<string, unknown> = statusOnly
    ? { admin_notes: parsed.data.admin_notes || null }
    : {
        quoted_price_pence: quoted,
        chef_payout_pence: payout,
        quote_summary: parsed.data.quote_summary || null,
        assigned_chef: parsed.data.assigned_chef || null,
        admin_notes: parsed.data.admin_notes || null,
      };

  if ((intent === 'send_quote' || intent === 'confirm' || intent === 'requote') && quoted == null) {
    redirect(`/chef-requests/${id}?error=needs_price`);
  }

  // Aikido 9.3: plain save must not move money once the quote has gone out — price
  // changes after that go through requote (back to quoted + customer email).
  if (intent === 'save') {
    const { data: current } = await createServiceRole()
      .from('chef_bookings')
      .select('status, quoted_price_pence, chef_payout_pence')
      .eq('id', id)
      .maybeSingle();
    if (current && current.status !== 'requested') {
      // Reject rather than silently drop, so the audit row never records a price that didn't stick.
      if (quoted !== current.quoted_price_pence || payout !== current.chef_payout_pence) {
        redirect(`/chef-requests/${id}?error=use_requote`);
      }
      delete update.quoted_price_pence;
      delete update.chef_payout_pence;
    }
  }

  const transition = intent === 'save' ? null : TRANSITIONS[intent];
  if (transition) update.status = transition.to;
  let query = createServiceRole().from('chef_bookings').update(update).eq('id', id);
  // Conditional on the current status, so a stale page or a concurrent
  // customer accept can't push the booking backwards.
  if (transition) query = query.in('status', transition.from);
  const { data: updated, error } = await query.select('id');

  if (error) {
    const reason = error.message.includes('confirmed_requires_price') ? 'needs_price' : 'save_failed';
    redirect(`/chef-requests/${id}?error=${reason}`);
  }
  // Zero rows: either the id is gone or the status guard rejected the move.
  if (!updated?.length) {
    redirect(`/chef-requests/${id}?error=${intent === 'save' ? 'save_failed' : 'bad_transition'}`);
  }

  // Every chef transition and quote edit was unaudited (PR2). Money fields
  // are recorded so a changed price has an author.
  await logAdminAction(createServiceRole(), user, {
    action: 'CHEF_REQUEST_TRANSITION',
    entityType: 'chef_booking',
    entityId: id,
    context: {
      intent,
      to_status: transition?.to ?? null,
      ...(statusOnly ? {} : { quoted_price_pence: quoted, chef_payout_pence: payout }),
    },
  });

  // Post-response: the composer escapes, reads the persisted row, and logs
  // (never throws) on a Resend failure. Both quote intents notify; the
  // customer needs the new price either way.
  if (intent === 'send_quote' || intent === 'requote') {
    const quoteUrl = customerAppUrl(`/bookings/chef/${id}`);
    after(() => emailChefQuote(createServiceRole(), id, quoteUrl));
  }

  const actionKey =
    intent === 'send_quote' || intent === 'requote'
      ? 'quote_sent'
      : intent === 'confirm'
        ? 'confirmed'
        : intent === 'reopen'
          ? 'reopened'
          : intent === 'complete'
            ? 'completed'
            : 'saved';

  revalidatePath('/chef-requests');
  redirect(`/chef-requests/${id}?saved=1&action=${actionKey}`);
}
