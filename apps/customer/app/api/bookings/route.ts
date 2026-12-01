import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createServiceRole } from '@urban-assist/db/server';
import { getRouteUser } from '@urban-assist/db/route-auth';
import { createBooking } from '@urban-assist/domain';
import { bookingCreateRateLimit } from '@urban-assist/integrations/redis';
import { extractErrorMessage, readJson, userFacingError } from '@urban-assist/utils';
import { SelectionsSchema, toSkuSelections } from '../../../lib/booking-selections';

/**
 * The booking service throws snake_case codes (`address_not_found`) and, on a
 * few paths, raw Postgres text. Neither belongs on a customer's screen. Each
 * known code maps to a stable `code` the client can branch on and a `message`
 * it can print verbatim; anything else collapses to a generic message via
 * userFacingError so schema text never leaks (UA-10).
 */
const KNOWN_CODES: Record<string, { status: number; message: string }> = {
  service_not_found: { status: 404, message: 'This service is no longer available. Pick another to continue.' },
  address_not_found: { status: 400, message: 'We could not find that address. Choose another or add a new one.' },
  addon_not_found: { status: 400, message: 'One of the add-ons is no longer available. Remove it and try again.' },
  addon_category_mismatch: { status: 400, message: 'Add-ons must be from the same category as the main service. Remove the mismatched one and try again.' },
  addons_require_sku_booking: { status: 400, message: 'Add-ons cannot be attached to this booking. Remove them and try again.' },
  variant_not_found: { status: 400, message: 'That option is no longer available. Pick it again and retry.' },
  addon_option_not_found: { status: 400, message: 'One of the extras is no longer available. Remove it and try again.' },
  addon_option_invalid: { status: 400, message: 'One of the extras has an invalid quantity. Adjust it and try again.' },
  customer_not_found: { status: 400, message: 'We could not find your account. Sign out and sign in again.' },
  account_suspended: { status: 403, message: 'This account cannot make bookings right now. Contact support for help.' },
  payment_setup_failed: { status: 502, message: 'Card payments are temporarily unavailable. Please try again shortly or choose cash.' },
  invalid_time: { status: 400, message: 'That time has passed. Pick a time in the future.' },
  postcode_not_covered: { status: 400, message: "We don't cover that postcode yet — email info@urbanassist.co.uk and we'll tell you when we do." },
};

const GENERIC_MESSAGE = 'We could not create your booking. Please try again.';

function mapBookingError(e: unknown): { status: number; code: string; message: string } {
  const raw = extractErrorMessage(e).trim();
  const known = KNOWN_CODES[raw];
  if (known) return { code: raw, ...known };
  // Dedupe index hit — the prose comes from booking-service and is safe to show.
  if (/already have an active booking/i.test(raw)) {
    return { status: 409, code: 'duplicate_booking', message: raw };
  }
  const message = userFacingError(e, GENERIC_MESSAGE);
  return { status: 400, code: 'booking_failed', message };
}

const Schema = z.object({
  provider_service_id: z.string().uuid().optional(),
  service_sku_id: z.string().uuid().optional(),
  address_id: z.string().uuid(),
  scheduled_at: z.string().datetime(),
  payment_method: z.enum(['card', 'cash']),
  promo_code: z.string().optional().nullable(),
  apply_wallet: z.boolean().optional(),
  notes: z.string().max(500).optional().nullable(),
  preferred_provider_id: z.string().uuid().optional().nullable(),
  addon_sku_ids: z.array(z.string().uuid()).max(10).optional(),
  selections: SelectionsSchema,
});

export async function POST(req: NextRequest) {
  const { user, denied } = await getRouteUser(await getSupabaseServer());
  if (!user) return denied;

  const rl = bookingCreateRateLimit();
  const { success } = await rl.limit(user.id);
  if (!success) return NextResponse.json({ error: 'too_many_requests' }, { status: 429 });

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const body = parsed.data;
  if (!body.provider_service_id && !body.service_sku_id) {
    return NextResponse.json({ error: 'service_required' }, { status: 400 });
  }

  try {
    const result = await createBooking(await getSupabaseServer(), createServiceRole(), {
      customerId: user.id,
      providerServiceId: body.provider_service_id,
      serviceSkuId: body.service_sku_id,
      addressId: body.address_id,
      scheduledAt: body.scheduled_at,
      paymentMethod: body.payment_method,
      promoCode: body.promo_code,
      applyWallet: body.apply_wallet,
      notes: body.notes,
      preferredProviderId: body.preferred_provider_id,
      addonSkuIds: body.addon_sku_ids,
      selections: toSkuSelections(body.selections),
    });
    return NextResponse.json(result);
  } catch (e: unknown) {
    const { status, code, message } = mapBookingError(e);
    // `error` keeps the old shape for any caller still reading it; it now
    // carries the stable code, never the raw exception text.
    return NextResponse.json({ error: code, code, message }, { status });
  }
}
