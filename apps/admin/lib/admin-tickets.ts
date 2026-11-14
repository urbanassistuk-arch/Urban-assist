import type { SupabaseClient } from '@supabase/supabase-js';
import { logAdminAction } from './admin-audit';
import { BOOKING_PAGE_SIZES, type BookingPageSize, DEFAULT_BOOKING_PAGE_SIZE } from './admin-bookings';
import { fetchAllRows } from './csv-export';

// Support ticket operations (PR9, module 8). Status workflow, assignment,
// priority/SLA, internal notes and customer replies — every write audited,
// every customer-facing change pushed as an in-app notification.

export const TICKET_STATUSES = ['open', 'in_review', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

/** from → allowed to. Reopen is always from resolved/closed back to open. */
export const TICKET_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  open: ['in_review', 'resolved', 'closed'],
  in_review: ['open', 'resolved', 'closed'],
  resolved: ['closed', 'open'],
  closed: ['open'],
};

export function canTicketTransition(from: string, to: string): boolean {
  return (TICKET_TRANSITIONS[from as TicketStatus] ?? []).includes(to as TicketStatus);
}

/** Pure: overdue = open/in_review with a due date in the past. */
export function isTicketOverdue(status: string, dueAt: string | null, now = Date.now()): boolean {
  return (status === 'open' || status === 'in_review') && !!dueAt && new Date(dueAt).getTime() < now;
}

export interface TicketFilters {
  status?: TicketStatus;
  priority?: TicketPriority;
  /** uuid, or 'me' resolved by the page to the actor id, or 'unassigned'. */
  assignee?: string;
  category?: string;
  q?: string;
  overdue: boolean;
}

export interface TicketPaging {
  page: number;
  pageSize: BookingPageSize;
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readTicketFilters(values: Record<string, string | string[] | undefined>): TicketFilters {
  const v = (k: string) => first(values[k])?.trim() || undefined;
  const status = v('status');
  const priority = v('priority');
  const assignee = v('assignee');
  return {
    status: (TICKET_STATUSES as readonly string[]).includes(status ?? '') ? (status as TicketStatus) : undefined,
    priority: (TICKET_PRIORITIES as readonly string[]).includes(priority ?? '') ? (priority as TicketPriority) : undefined,
    assignee: assignee === 'me' || assignee === 'unassigned' || (assignee && UUID.test(assignee)) ? assignee : undefined,
    category: v('category')?.slice(0, 60),
    q: v('q')?.slice(0, 80),
    overdue: first(values.overdue) === '1',
  };
}

export function readTicketPaging(values: Record<string, string | string[] | undefined>): TicketPaging {
  const page = Math.max(1, Number(first(values.page) ?? 1) || 1);
  const limit = Number(first(values.limit) ?? DEFAULT_BOOKING_PAGE_SIZE);
  const pageSize = (BOOKING_PAGE_SIZES as readonly number[]).includes(limit)
    ? (limit as BookingPageSize)
    : DEFAULT_BOOKING_PAGE_SIZE;
  return { page, pageSize };
}

export interface AdminTicketRow {
  id: string;
  booking_id: string | null;
  raised_by: string;
  category: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  due_at: string | null;
  first_response_at: string | null;
  assigned_to: string | null;
  created_at: string;
  resolved_at: string | null;
  customer_name: string | null;
  customer_email: string | null;
  assignee_name: string | null;
  overdue: boolean;
}

const TICKET_LIST_SELECT = `
  id, booking_id, raised_by, category, description, status, priority, due_at, first_response_at,
  assigned_to, created_at, resolved_at,
  customer:profiles!support_tickets_raised_by_fkey(full_name, email),
  assignee:profiles!support_tickets_assigned_to_fkey(full_name)
`;

function mapRows(data: unknown): AdminTicketRow[] {
  const now = Date.now();
  return ((data ?? []) as any[]).map((t) => ({
    id: t.id,
    booking_id: t.booking_id ?? null,
    raised_by: t.raised_by,
    category: t.category,
    description: t.description,
    status: t.status,
    priority: t.priority ?? 'normal',
    due_at: t.due_at ?? null,
    first_response_at: t.first_response_at ?? null,
    assigned_to: t.assigned_to ?? null,
    created_at: t.created_at,
    resolved_at: t.resolved_at ?? null,
    customer_name: t.customer?.full_name ?? null,
    customer_email: t.customer?.email ?? null,
    assignee_name: t.assignee?.full_name ?? null,
    overdue: isTicketOverdue(t.status, t.due_at ?? null, now),
  }));
}

function applyFilters(query: any, f: TicketFilters, actorId: string) {
  let q = query;
  if (f.status) q = q.eq('status', f.status);
  if (f.priority) q = q.eq('priority', f.priority);
  if (f.assignee === 'me') q = q.eq('assigned_to', actorId);
  else if (f.assignee === 'unassigned') q = q.is('assigned_to', null);
  else if (f.assignee) q = q.eq('assigned_to', f.assignee);
  if (f.category) q = q.eq('category', f.category);
  if (f.q) q = q.ilike('description', `%${f.q}%`);
  if (f.overdue) q = q.in('status', ['open', 'in_review']).lt('due_at', new Date().toISOString());
  return q;
}

export async function listAdminTickets(
  db: SupabaseClient,
  actorId: string,
  filters: TicketFilters,
  paging: TicketPaging,
): Promise<{ tickets: AdminTicketRow[]; count: number; page: number; pageCount: number }> {
  const { page: requestedPage, pageSize } = paging;
  const run = (page: number) =>
    applyFilters(db.from('support_tickets').select(TICKET_LIST_SELECT, { count: 'exact' }), filters, actorId)
      // Urgent first, then oldest open: the queue reads top-down.
      .order('status', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1);

  let { data, error, count } = await run(requestedPage);
  if (error && error.code === 'PGRST103') {
    const head = await applyFilters(db.from('support_tickets').select('id', { count: 'exact', head: true }), filters, actorId);
    if (head.error) throw head.error;
    const total = head.count ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    if (pageCount >= requestedPage) return { tickets: [], count: total, page: pageCount, pageCount };
    ({ data, error, count } = await run(pageCount));
    if (error) throw error;
    return { tickets: mapRows(data), count: count ?? total, page: pageCount, pageCount };
  }
  if (error) throw error;
  const total = count ?? 0;
  return { tickets: mapRows(data), count: total, page: requestedPage, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Export path: the same filters, newest first, capped (PR12). */
export async function exportTicketRows(
  db: SupabaseClient,
  actorId: string,
  filters: TicketFilters,
  cap: number,
): Promise<AdminTicketRow[]> {
  // Paged: a single .limit() is silently capped at PostgREST max_rows (audit #8).
  const data = await fetchAllRows(
    (from, to) =>
      applyFilters(db.from('support_tickets').select(TICKET_LIST_SELECT), filters, actorId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    Math.min(Math.max(cap, 1), 10_000),
  );
  return mapRows(data);
}

type Db = any;
type Actor = { id: string };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status: number };

async function loadTicket(db: Db, ticketId: string) {
  const { data, error } = await db
    .from('support_tickets')
    .select('id, status, raised_by, assigned_to, priority, first_response_at')
    .eq('id', ticketId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: string; status: TicketStatus; raised_by: string; assigned_to: string | null; priority: TicketPriority; first_response_at: string | null } | null;
}

export async function setTicketStatus(
  db: Db,
  actor: Actor,
  input: { ticketId: string; status: TicketStatus; request?: Request | null },
): Promise<Result<{ from: TicketStatus; to: TicketStatus }>> {
  const t = await loadTicket(db, input.ticketId);
  if (!t) return { ok: false, error: 'ticket_not_found', status: 404 };
  if (t.status === input.status) return { ok: true, from: t.status, to: t.status };
  if (!canTicketTransition(t.status, input.status)) {
    return { ok: false, error: `cannot_move_${t.status}_to_${input.status}`, status: 409 };
  }
  const patch: Record<string, unknown> = { status: input.status };
  if (input.status === 'resolved' || input.status === 'closed') patch.resolved_at = new Date().toISOString();
  if (input.status === 'open') patch.resolved_at = null;
  const { error } = await db.from('support_tickets').update(patch).eq('id', t.id).eq('status', t.status);
  if (error) return { ok: false, error: error.message, status: 400 };

  if (input.status === 'resolved' || input.status === 'closed') {
    await db.from('notifications').insert({
      profile_id: t.raised_by,
      type: 'ticket.updated',
      payload: {
        ticket_id: t.id,
        status: input.status,
        title: input.status === 'resolved' ? 'Your support request was resolved' : 'Your support request was closed',
        body: 'Open Help to see the outcome. Reply there if anything is still wrong.',
        link: '/help',
      },
    });
  }
  await logAdminAction(db, actor, {
    action: 'TICKET_STATUS_SET',
    entityType: 'support_ticket',
    entityId: t.id,
    context: { from: t.status, to: input.status },
    request: input.request ?? null,
  });
  return { ok: true, from: t.status, to: input.status };
}

export async function assignTicket(
  db: Db,
  actor: Actor,
  input: { ticketId: string; assignedTo: string | null; request?: Request | null },
): Promise<Result> {
  const t = await loadTicket(db, input.ticketId);
  if (!t) return { ok: false, error: 'ticket_not_found', status: 404 };
  const { error } = await db.from('support_tickets').update({ assigned_to: input.assignedTo }).eq('id', t.id);
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: 'TICKET_ASSIGN',
    entityType: 'support_ticket',
    entityId: t.id,
    context: { from: t.assigned_to, to: input.assignedTo },
    request: input.request ?? null,
  });
  return { ok: true };
}

export async function setTicketPriority(
  db: Db,
  actor: Actor,
  input: { ticketId: string; priority?: TicketPriority; dueAt?: string | null; request?: Request | null },
): Promise<Result> {
  const t = await loadTicket(db, input.ticketId);
  if (!t) return { ok: false, error: 'ticket_not_found', status: 404 };
  const patch: Record<string, unknown> = {};
  if (input.priority) patch.priority = input.priority;
  if (input.dueAt !== undefined) patch.due_at = input.dueAt;
  if (!Object.keys(patch).length) return { ok: true };
  const { error } = await db.from('support_tickets').update(patch).eq('id', t.id);
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: 'TICKET_PRIORITY_SET',
    entityType: 'support_ticket',
    entityId: t.id,
    context: { previous_priority: t.priority, ...patch },
    request: input.request ?? null,
  });
  return { ok: true };
}

export type TicketMessage = {
  id: string;
  ticket_id: string;
  author_id: string | null;
  kind: 'note' | 'reply';
  body: string;
  created_at: string;
};

export async function addTicketMessage(
  db: Db,
  actor: Actor,
  input: { ticketId: string; kind: 'note' | 'reply'; body: string; request?: Request | null },
): Promise<Result<{ id: string }>> {
  const body = input.body.trim();
  if (body.length < 1 || body.length > 4000) return { ok: false, error: 'invalid_body', status: 400 };
  const t = await loadTicket(db, input.ticketId);
  if (!t) return { ok: false, error: 'ticket_not_found', status: 404 };

  const { data, error } = await db
    .from('support_ticket_messages')
    .insert({ ticket_id: t.id, author_id: actor.id, kind: input.kind, body })
    .select('id')
    .single();
  if (error) return { ok: false, error: error.message, status: 400 };

  if (input.kind === 'reply') {
    if (!t.first_response_at) {
      await db.from('support_tickets').update({ first_response_at: new Date().toISOString() }).eq('id', t.id);
    }
    await db.from('notifications').insert({
      profile_id: t.raised_by,
      type: 'ticket.reply',
      payload: {
        ticket_id: t.id,
        message_id: data.id,
        title: 'Support replied to your request',
        body: body.length > 140 ? `${body.slice(0, 137)}…` : body,
        link: '/help',
      },
    });
  }
  await logAdminAction(db, actor, {
    action: input.kind === 'reply' ? 'TICKET_REPLY' : 'TICKET_NOTE',
    entityType: 'support_ticket',
    entityId: t.id,
    context: { message_id: data.id, body },
    request: input.request ?? null,
  });
  return { ok: true, id: data.id as string };
}

export async function listTicketMessages(db: Db, ticketId: string): Promise<TicketMessage[]> {
  const { data, error } = await db
    .from('support_ticket_messages')
    .select('id, ticket_id, author_id, kind, body, created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as TicketMessage[];
}
