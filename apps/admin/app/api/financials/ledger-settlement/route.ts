import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { extractErrorMessage, readJson, safeRouteError } from '@urban-assist/utils';
import { requireAdminPermission } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';

export const dynamic = 'force-dynamic';

// Records money a provider paid the platform outside Stripe (bank transfer) against
// their cash-commission balance. Without this a cash-only provider over the debt cap
// has no way back under it. Append-only: a mistake is corrected by a second row.
const Schema = z.object({
  providerId: z.string().uuid(),
  amountPence: z.number().int().positive().max(1_000_000),
  note: z.string().trim().min(3).max(300),
});

export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const rlRes = await adminActionRateLimit('ledger-settlement', 20, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { providerId, amountPence, note } = parsed.data;

    // Never settle more than is owed: an over-settlement is a credit nothing pays out.
    const { data: balances, error: balanceError } = await (db as any).rpc('provider_ledger_balances', {
      p_provider_id: providerId,
    });
    if (balanceError) throw balanceError;
    const owed = Number((balances as Array<{ owed_pence: number }> | null)?.[0]?.owed_pence ?? 0);
    if (amountPence > owed) {
      return NextResponse.json({ error: 'amount_exceeds_owed', owed_pence: Math.max(owed, 0) }, { status: 409 });
    }

    const { error } = await (db as any).from('provider_ledger').insert({
      provider_id: providerId,
      kind: 'settlement',
      amount_pence: -amountPence,
      note,
      actor_user_id: user.id,
    });
    if (error) throw error;

    await logAdminAction(db, user, {
      action: 'CASH_COMMISSION_SETTLEMENT',
      entityType: 'provider',
      entityId: providerId,
      context: { amount_pence: amountPence, note, owed_before_pence: owed },
      request: req,
    });
    return NextResponse.json({ success: true, owed_pence: owed - amountPence });
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status =
      raw === 'unauthorized' || raw === 'mfa_required' ? 401 : raw === 'forbidden' ? 403 : 500;
    if (status === 500) console.error('[admin/financials/ledger-settlement] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'internal_server_error') }, { status });
  }
}
