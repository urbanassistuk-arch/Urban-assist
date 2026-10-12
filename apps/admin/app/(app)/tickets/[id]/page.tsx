import * as React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireAdminPermission } from '@/lib/admin-auth';
import { permissionsFromRoles } from '@/lib/admin-policy';
import { listTicketMessages } from '@/lib/admin-tickets';
import { isUuid } from '@urban-assist/utils';
import { ChevronLeft } from 'lucide-react';
import { TicketClient } from './ticket-client';

export const dynamic = 'force-dynamic';

export default async function SupportTicketDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) notFound();
  const { db, user, roles } = await requireAdminPermission('can_manage_tickets');

  // 1. Fetch support ticket details
  const { data: ticket, error } = await (db as any)
    .from('support_tickets')
    .select('*, customer:profiles!support_tickets_raised_by_fkey(id, full_name, email, phone)')
    .eq('id', params.id)
    .single();

  if (error || !ticket) {
    notFound();
  }

  // 2. Fetch booking details if attached
  let booking = null;
  let provider = null;
  let payment: {
    amount_pence: number;
    status: string;
    method: string;
  } | null = null;
  if (ticket.booking_id) {
    const { data: b } = await (db as any)
      .from('bookings')
      .select('*, address:addresses(*)')
      .eq('id', ticket.booking_id)
      .single();
    booking = b;

    if (booking?.provider_id) {
      const { data: p } = await (db as any)
        .from('profiles')
        .select('id, full_name, email, phone, rating_avg')
        .eq('id', booking.provider_id)
        .single();
      provider = p;
    }

    const { data: pay } = await (db as any)
      .from('payments')
      .select('amount_pence, status, method')
      .eq('booking_id', ticket.booking_id)
      .in('status', ['succeeded', 'authorized', 'refunded'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    payment = pay;
  }

  // Staff options for assignment — admin_user_roles is service-role readable only.
  const { data: staffRows } = await (db as any)
    .from('admin_user_roles')
    .select('user_id, profile:profiles!admin_user_roles_user_id_fkey(full_name, email)');
  const staffOptions: { id: string; name: string }[] = Array.from(
    new Map<string, { id: string; name: string }>(
      (staffRows ?? []).map((row: any) => [
        row.user_id,
        { id: row.user_id as string, name: (row.profile?.full_name || row.profile?.email || 'Unnamed admin') as string },
      ]),
    ).values(),
  ).sort((a, b) => a.name.localeCompare(b.name));

  // 3. Fetch Left Sidebar: support tickets list queue
  const { data: queue } = await db
    .from('support_tickets')
    .select('id, category, status')
    .in('status', ['open', 'in_review'])
    .order('created_at', { ascending: false });

  // 4. Fetch consolidated system audit timeline & analytics events
  const timeline: any[] = [];

  // Admin actions on this ticket and on its booking, from the immutable
  // audit.admin_action_logs (PR2). The legacy trigger table public.audit_log
  // recorded actor=null for everything the admin app does via service role,
  // so it is no longer read here.
  const entityIds = [params.id, ticket.booking_id].filter(Boolean) as string[];
  const auditRows = (
    await Promise.all(
      entityIds.map((entityId) =>
        (db as any).rpc('get_admin_action_logs', {
          p_actor_user_id: user.id,
          p_entity_id: entityId,
          p_limit: 200,
        }),
      ),
    )
  ).flatMap((res) => (res.data ?? []) as any[]);
  const auditActorIds = Array.from(new Set(auditRows.map((r) => r.actor_user_id as string)));
  const { data: auditActors } = auditActorIds.length
    ? await (db as any).from('profiles').select('id, full_name').in('id', auditActorIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const auditActorName = new Map(
    (auditActors ?? []).map((a: { id: string; full_name: string | null }) => [a.id, a.full_name]),
  );
  for (const ev of auditRows) {
    timeline.push({
      id: `audit-${ev.id}`,
      timestamp: ev.created_at,
      actor: auditActorName.get(ev.actor_user_id) || 'Admin',
      action: ev.action_type,
      description: String(ev.action_type).toLowerCase().replace(/_/g, ' '),
      metadata: ev.context ?? {},
    });
  }

  // Internal notes and customer replies (PR9) live in support_ticket_messages.
  const messages = await listTicketMessages(db, params.id);
  const messageAuthorIds = Array.from(new Set(messages.map((m) => m.author_id).filter(Boolean))) as string[];
  const { data: messageAuthors } = messageAuthorIds.length
    ? await (db as any).from('profiles').select('id, full_name').in('id', messageAuthorIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const messageAuthorName = new Map(
    (messageAuthors ?? []).map((a: { id: string; full_name: string | null }) => [a.id, a.full_name]),
  );
  for (const m of messages) {
    timeline.push({
      id: `message-${m.id}`,
      timestamp: m.created_at,
      actor: (m.author_id && messageAuthorName.get(m.author_id)) || 'Admin',
      action: m.kind === 'reply' ? 'ticket_reply' : 'ticket_note',
      description: m.kind === 'reply' ? 'Reply sent to customer' : 'Internal Note Added',
      metadata: { note: m.body, kind: m.kind },
    });
  }

  // Fetch from analytics_events
  // payload->>ticket_id catches admin-authored events (internal notes carry the
  // admin's profile_id, which the old profile-only filter silently excluded).
  const { data: analyticsEvents } = await db
    .from('analytics_events')
    .select('*, profile:profiles(full_name)')
    .or(
      `payload->>ticket_id.eq.${params.id},profile_id.eq.${ticket.raised_by}${provider ? `,profile_id.eq.${provider.id}` : ''}`,
    )
    .order('created_at', { ascending: true });

  if (analyticsEvents) {
    analyticsEvents.forEach((ev) => {
      // Filter client events relevant to this ticket/booking
      const payload = ev.payload || {};
      // ticket_note rows were migrated into support_ticket_messages (PR9) and
      // render from there; skip them here so a note never shows twice.
      if (ev.type === 'ticket_note') return;
      const isRelevant =
        payload.ticket_id === params.id ||
        (ticket.booking_id && payload.booking_id === ticket.booking_id);

      if (isRelevant) {
        timeline.push({
          id: `analytics-${ev.id}`,
          timestamp: ev.created_at,
          actor: ev.profile?.full_name || 'System',
          action: ev.type,
          description: ev.type === 'ticket_note' ? `Internal Note Added` : `${ev.type.replace(/_/g, ' ')}`,
          metadata: payload,
        });
      }
    });
  }

  // Sort timeline chronologically (earliest to latest)
  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return (
    <div className="h-full flex flex-col -mx-4 lg:-mx-8 -my-6">
      {/* Mobile Header back link */}
      <div className="lg:hidden bg-white border-b border-hairline p-4 flex items-center gap-3">
        <Link href="/tickets" className="text-ink">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-bold text-ink text-sm">Ticket #{ticket.id.slice(0, 8)}</h1>
          <p className="text-[11px] text-muted">{ticket.category}</p>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel: Ticket Queue (Desktop) */}
        <aside className="hidden lg:flex w-72 shrink-0 flex-col border-r border-hairline bg-white">
          <div className="p-4 border-b border-hairline bg-bg/20">
            <h2 className="font-bold text-ink text-sm">Open Tickets ({queue?.length ?? 0})</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {queue?.map((q) => (
              <Link
                key={q.id}
                href={`/tickets/${q.id}`}
                className={`block p-3 rounded-xl transition ${
                  q.id === ticket.id
                    ? 'bg-ink text-bg font-semibold'
                    : 'text-ink hover:bg-hairline/30'
                }`}
              >
                <div className="text-xs truncate">{q.category}</div>
                <div className={`text-[11px] uppercase font-mono-utility mt-1 ${q.id === ticket.id ? 'text-bg/85 font-semibold' : 'text-accent-deep'}`}>
                  {q.status}
                </div>
              </Link>
            ))}
          </div>
        </aside>

        {/* Interactive Client Panel (Center Timeline & Right actions) */}
        <main className="flex-1 flex flex-col bg-bg/50 overflow-hidden">
          <TicketClient
            ticket={ticket}
            booking={booking}
            provider={provider}
            payment={payment}
            timeline={timeline}
            staffOptions={staffOptions}
            canManagePayments={permissionsFromRoles(roles).can_manage_payments}
          />
        </main>
      </div>
    </div>
  );
}
