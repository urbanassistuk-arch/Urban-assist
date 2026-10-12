import { NextResponse } from 'next/server';
import { z } from 'zod';
import { releaseProviderEarnings } from '@urban-assist/integrations/stripe';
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
    const parsed = Schema.safeParse(await req.json());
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

    const { data: completed, error } = await db
      .from('bookings')
      .select('provider_id')
      .eq('status', 'completed')
      .not('provider_id', 'is', null);
    if (error) throw error;

    const providerIds = [...new Set((completed ?? []).map((booking) => booking.provider_id))].filter(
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
          error: providerError instanceof Error ? providerError.message : 'release_failed',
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
    const message = error instanceof Error ? error.message : 'internal_server_error';
    const status =
      message === 'unauthorized' || message === 'mfa_required'
        ? 401
        : message === 'forbidden'
          ? 403
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
