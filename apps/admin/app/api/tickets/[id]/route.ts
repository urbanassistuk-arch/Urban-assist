import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractErrorMessage, isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { requireAdminPermission } from '../../../../lib/admin-auth';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  assignTicket,
  setTicketPriority,
  setTicketStatus,
} from '../../../../lib/admin-tickets';

export const dynamic = 'force-dynamic';

const Schema = z
  .object({
    status: z.enum(TICKET_STATUSES).optional(),
    assigned_to: z.string().uuid().nullable().optional(),
    priority: z.enum(TICKET_PRIORITIES).optional(),
    due_at: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine(
    (body) =>
      body.status !== undefined ||
      body.assigned_to !== undefined ||
      body.priority !== undefined ||
      body.due_at !== undefined,
    { message: 'status, assigned_to, priority or due_at is required' },
  );

// Ticket workflow (PR9): transitions, assignment, priority/SLA. Each goes
// through lib/admin-tickets which audits and notifies the customer.
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'ticket_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_tickets');
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

    if (parsed.data.status !== undefined) {
      const r = await setTicketStatus(db, user, { ticketId: params.id, status: parsed.data.status, request: req });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'ticket_update_failed');
        if (error === 'ticket_update_failed') console.error('[admin/tickets/status]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
    }
    if (parsed.data.assigned_to !== undefined) {
      const r = await assignTicket(db, user, { ticketId: params.id, assignedTo: parsed.data.assigned_to, request: req });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'ticket_assign_failed');
        if (error === 'ticket_assign_failed') console.error('[admin/tickets/assign]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
    }
    if (parsed.data.priority !== undefined || parsed.data.due_at !== undefined) {
      const r = await setTicketPriority(db, user, {
        ticketId: params.id,
        priority: parsed.data.priority,
        dueAt: parsed.data.due_at,
        request: req,
      });
      if (!r.ok) {
        const error = safeRouteError(r.error, 'ticket_update_failed');
        if (error === 'ticket_update_failed') console.error('[admin/tickets/priority]', r.error);
        return NextResponse.json({ error }, { status: r.status });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    // Inline mapping (not getAuthErrorStatus): route.test.ts mocks lib/admin-auth wholesale.
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'unauthorized' || raw === 'mfa_required' ? 401 : 400;
    const message = safeRouteError(e, 'ticket_update_failed');
    if (message === 'ticket_update_failed') console.error('[admin/tickets/id] PATCH failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}
