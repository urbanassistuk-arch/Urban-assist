import { NextResponse } from 'next/server';
import { z } from 'zod';
import { releaseProviderEarnings } from '@urban-assist/integrations/stripe';
import { adminActionRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { extractErrorMessage, readJson, safeRouteError } from '@urban-assist/utils';
import { requireAdminPermission } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';

export const dynamic = 'force-dynamic';

const Schema = z
  .object({
    providerId: z.string().uuid().optional(),
    batch: z.boolean().optional(),
  })
  .refine((value) => Boolean(value.providerId) !== Boolean(value.batch), {
    message: 'Provide exactly one of providerId or batch',
  });

export async function POST(req: Request) {
  try {
    const { db, user } = await requireAdminPermission('can_manage_payments');
    const rlRes = await adminActionRateLimit('payout', 10, '15 m').limit(user.id);
    if (!rlRes.success) return rateLimited(rlRes);
    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = Schema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    if (parsed.data.providerId) {
      const result = await releaseProviderEarnings(db, parsed.data.providerId);
      await logAdminAction(db, user, {
        action: 'PAYOUT_TRIGGER',
        entityType: 'provider',
        entityId: parsed.data.providerId,
        context: result,
        request: req,
      });
      return NextResponse.json({ success: true, ...result });
    }

    // Providers with something to release, from the payable queue — not every
    // completed booking, which PostgREST capped at max_rows (audit #8).
    // ponytail: up to 500 queued bookings per run; "Release all" again picks up the rest.
    const { data: completed, error } = await (db as any).rpc('payout_release_queue', {
      p_limit: 500,
      p_admin_release: true,
    });
    if (error) throw error;

    const providerIds = [...new Set(((completed ?? []) as { provider_id: string | null }[]).map((booking) => booking.provider_id))].filter(
      (providerId): providerId is string => Boolean(providerId),
    );
    const processed: Array<
      Awaited<ReturnType<typeof releaseProviderEarnings>> & {
        provider_id: string;
        error?: string;
      }
    > = [];
    for (const providerId of providerIds) {
      try {
        const result = await releaseProviderEarnings(db, providerId);
        processed.push({ provider_id: providerId, ...result });
      } catch (providerError) {
        processed.push({
          provider_id: providerId,
          released: 0,
          processing: 0,
          alreadyPaid: 0,
          failed: 0,
          held: 0,
          error: safeRouteError(providerError, 'release_failed', { allowProse: true }),
        });
      }
    }

    await logAdminAction(db, user, {
      action: 'PAYOUT_BATCH_TRIGGER',
      entityType: 'payout',
      entityId: user.id,
      context: { provider_count: providerIds.length, processed },
      request: req,
    });
    return NextResponse.json({ success: true, processed });
  } catch (error: unknown) {
    const raw = extractErrorMessage(error).trim();
    const status =
      raw === 'unauthorized' || raw === 'mfa_required'
        ? 401
        : raw === 'forbidden'
          ? 403
          : 500;
    if (status === 500) console.error('[admin/financials/payout] failed:', error);
    return NextResponse.json({ error: safeRouteError(error, 'internal_server_error') }, { status });
  }
}
