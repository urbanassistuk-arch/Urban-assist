import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Bell, Megaphone } from 'lucide-react';
import { Button, Input, Select, Textarea } from '@urban-assist/ui';

import { requireAdminPermission } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/admin-audit';
import {
  MESSAGE_LIMITS,
  MessageSchema,
  countBroadcastRecipients,
  createAndEnqueueBroadcast,
  describeSegment,
  listBroadcasts,
  segmentFromForm,
} from '@/lib/admin-notifications';
import { PageHeader, BentoTile, TableTile, StatusChip, BentoEmpty, SectionHeader } from '@/components/bento';

export const dynamic = 'force-dynamic';

// Admin broadcast (PR4, module 4). Push + in-app only: the row goes into
// public.notifications and the existing dispatcher delivers it. No email, no
// SMS. Two submit buttons share one form via bound formAction (Next drops the
// submitter's value, so a hidden intent input would not survive).

function readForm(formData: FormData) {
  const message = MessageSchema.safeParse({
    title: String(formData.get('title') ?? ''),
    body: String(formData.get('body') ?? ''),
    link: String(formData.get('link') ?? ''),
  });
  let segment;
  try {
    segment = segmentFromForm({
      role: formData.get('role'),
      kyc_status: formData.get('kyc_status'),
      city: formData.get('city'),
      has_booking_since: formData.get('has_booking_since'),
    });
  } catch {
    return { ok: false as const, error: 'invalid_segment' };
  }
  if (!message.success) return { ok: false as const, error: 'invalid_message' };
  return { ok: true as const, message: message.data, segment };
}

function backWith(params: Record<string, string | undefined>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  redirect(`/notifications?${qs.toString()}`);
}

function echo(formData: FormData) {
  // Keep what was typed in the URL so the form re-fills after a redirect.
  return {
    title: String(formData.get('title') ?? ''),
    body: String(formData.get('body') ?? ''),
    link: String(formData.get('link') ?? ''),
    role: String(formData.get('role') ?? ''),
    kyc_status: String(formData.get('kyc_status') ?? ''),
    city: String(formData.get('city') ?? ''),
    has_booking_since: String(formData.get('has_booking_since') ?? ''),
  };
}

async function previewBroadcast(formData: FormData) {
  'use server';
  const { db } = await requireAdminPermission('can_manage_users');
  let segment;
  try {
    segment = segmentFromForm({
      role: formData.get('role'),
      kyc_status: formData.get('kyc_status'),
      city: formData.get('city'),
      has_booking_since: formData.get('has_booking_since'),
    });
  } catch {
    backWith({ ...echo(formData), error: 'invalid_segment' });
    return;
  }
  const count = await countBroadcastRecipients(db, segment);
  backWith({ ...echo(formData), preview: String(count) });
}

async function sendBroadcast(formData: FormData) {
  'use server';
  const { db, user } = await requireAdminPermission('can_manage_users');
  const parsed = readForm(formData);
  if (!parsed.ok) {
    backWith({ ...echo(formData), error: parsed.error });
    return;
  }
  const result = await createAndEnqueueBroadcast(db, user.id, parsed.message, parsed.segment);
  if (!result.ok) {
    backWith({ ...echo(formData), error: result.error });
    return;
  }
  await logAdminAction(db, user, {
    action: 'BROADCAST_SEND',
    entityType: 'admin_broadcast',
    entityId: result.id,
    context: { title: parsed.message.title, segment: parsed.segment, recipients: result.recipients },
  });
  revalidatePath('/notifications');
  redirect(`/notifications?sent=${result.recipients}`);
}

const ERRORS: Record<string, string> = {
  invalid_message: `Title (max ${MESSAGE_LIMITS.title}) and body (max ${MESSAGE_LIMITS.body}) are required. Links must be in-app paths like /bookings.`,
  invalid_segment: 'Check the audience filters.',
};

export default async function NotificationsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const { db } = await requireAdminPermission('can_manage_users');
  const v = (k: string) => {
    const raw = searchParams[k];
    return (Array.isArray(raw) ? raw[0] : raw) ?? '';
  };
  const broadcasts = await listBroadcasts(db);
  const error = v('error');
  const preview = v('preview');
  const sent = v('sent');

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Compose a push + in-app message for everyone or a segment. Delivery is gradual (about 25 devices a minute)."
        action={<Bell className="h-5 w-5 text-muted" aria-hidden />}
      />

      {sent && (
        <p role="status" className="mb-4 rounded-xl border border-hairline bg-white px-4 py-2 text-sm text-ink">
          Queued for {sent} {sent === '1' ? 'person' : 'people'}.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/5 px-4 py-2 text-sm font-semibold text-danger">
          {ERRORS[error] ?? error}
        </p>
      )}

      <BentoTile static className="mb-8 !justify-start">
        <SectionHeader title="New broadcast" />
        <form className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs font-bold text-ink" htmlFor="bc-title">Title</label>
            <Input id="bc-title" name="title" required maxLength={MESSAGE_LIMITS.title} defaultValue={v('title')} placeholder="Bank holiday hours" />
            <label className="block text-xs font-bold text-ink" htmlFor="bc-body">Message</label>
            <Textarea id="bc-body" name="body" required maxLength={MESSAGE_LIMITS.body} rows={4} defaultValue={v('body')} placeholder="We're open as usual on Monday…" />
            <label className="block text-xs font-bold text-ink" htmlFor="bc-link">In-app link (optional)</label>
            <Input id="bc-link" name="link" maxLength={MESSAGE_LIMITS.link} defaultValue={v('link')} placeholder="/bookings" />
          </div>
          <div className="space-y-3">
            <p className="text-xs font-bold text-ink">Audience</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-muted">
                Who
                <Select name="role" defaultValue={v('role')} className="mt-1">
                  <option value="">Everyone</option>
                  <option value="customer">Customers</option>
                  <option value="provider">Providers</option>
                </Select>
              </label>
              <label className="text-xs text-muted">
                KYC status (providers)
                <Select name="kyc_status" defaultValue={v('kyc_status')} className="mt-1">
                  <option value="">Any</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </Select>
              </label>
              <label className="text-xs text-muted">
                City (customers, any saved address)
                <Input name="city" defaultValue={v('city')} placeholder="London" className="mt-1" maxLength={80} />
              </label>
              <label className="text-xs text-muted">
                Booked since (customers)
                <Input type="date" name="has_booking_since" defaultValue={v('has_booking_since')} className="mt-1" />
              </label>
            </div>
            {preview !== '' && (
              <p role="status" className="text-sm text-ink">
                <span className="font-semibold">{preview}</span> {preview === '1' ? 'person' : 'people'} match this audience right now.
              </p>
            )}
            <p className="text-[11px] text-muted">Blocked accounts are never included.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" formAction={previewBroadcast} variant="outline" className="font-semibold">
                Preview audience
              </Button>
              <Button type="submit" formAction={sendBroadcast} className="font-semibold">
                Send broadcast
              </Button>
            </div>
          </div>
        </form>
      </BentoTile>

      <SectionHeader title="Sent broadcasts" />
      {broadcasts.length === 0 ? (
        <TableTile>
          <BentoEmpty icon={Megaphone} message="No broadcasts yet." />
        </TableTile>
      ) : (
        <TableTile>
          <table className="w-full border-collapse text-left text-sm text-ink">
            <thead>
              <tr className="border-b border-hairline bg-bg/40 text-xs uppercase tracking-wider text-muted">
                <th className="px-5 py-3 font-semibold">Sent</th>
                <th className="px-5 py-3 font-semibold">Message</th>
                <th className="px-5 py-3 font-semibold">Audience</th>
                <th className="px-5 py-3 font-semibold">Recipients</th>
                <th className="px-5 py-3 font-semibold">Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {broadcasts.map((b) => (
                <tr key={b.id} className="transition-colors hover:bg-bg/60">
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-muted">
                    {new Date(b.enqueued_at ?? b.created_at).toLocaleString('en-GB')}
                  </td>
                  <td className="px-5 py-3">
                    <p className="font-semibold">{b.title}</p>
                    <p className="line-clamp-2 text-xs text-muted">{b.body}</p>
                  </td>
                  <td className="px-5 py-3 text-xs text-muted">{describeSegment(b.segment)}</td>
                  <td className="px-5 py-3 font-mono text-xs">{b.recipient_count ?? '—'}</td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      <StatusChip tone="success" mono>{b.delivery.sent} sent</StatusChip>
                      {b.delivery.pending > 0 && <StatusChip tone="pending" mono>{b.delivery.pending} pending</StatusChip>}
                      {b.delivery.failed > 0 && <StatusChip tone="danger" mono>{b.delivery.failed} failed</StatusChip>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableTile>
      )}
    </div>
  );
}
