import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { isUuid } from '@urban-assist/utils';
import { assignTicket, updateTicketStatus } from '@urban-assist/domain/admin';
import { requireAdminPermission } from '../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

const Schema = z
  .object({
    status: z.enum(['open', 'in_review', 'resolved', 'closed']).optional(),
    assigned_to: z.string().uuid().nullable().optional(),
  })
  .refine((body) => body.status !== undefined || body.assigned_to !== undefined, {
    message: 'status or assigned_to is required',
  });

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'ticket_not_found' }, { status: 404 });
  try {
    const db = await getSupabaseServer();
    await requireAdminPermission('can_manage_tickets');
    const parsed = Schema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

    const admin = createServiceRole();
    if (parsed.data.status !== undefined) {
      await updateTicketStatus(db, admin, params.id, parsed.data.status);
    }
    if (parsed.data.assigned_to !== undefined) {
      await assignTicket(db, admin, params.id, parsed.data.assigned_to);
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    const status = e.message === 'forbidden' ? 403 : e.message === 'unauthorized' || e.message === 'mfa_required' ? 401 : 400;
    return NextResponse.json({ error: e.message }, { status });
  }
}
