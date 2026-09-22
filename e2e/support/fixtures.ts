import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SEED, supabaseConfig } from './env';

// Fixture helpers for the E2E suites. Everything here writes to the LOCAL stack
// only (supabaseConfig() refuses non-local hosts) and cleans up after itself via
// the returned dispose list.

export interface CreatedBooking {
  bookingId: string;
  offerId?: string;
  [key: string]: unknown;
}

export function serviceClient(): SupabaseClient {
  const { url, serviceKey } = supabaseConfig();
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing — is the local stack set up?');
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * A pending_match booking for the seeded customer, plus a pending offer row for
 * the seeded provider. This mirrors what sendNextOffer/match-cascade produce so
 * the provider spec can exercise accept → status ladder deterministically.
 */
export async function createOfferedBooking(
  admin: SupabaseClient,
  overrides: Partial<{ providerId: string }> = {},
): Promise<CreatedBooking> {
  // Far-future slot avoids the provider-overlap exclusion constraint vs seed data.
  const scheduledAt = new Date(Date.now() + 120 * 24 * 60 * 60_000).toISOString();

  let categoryId: string | undefined;
  {
    const { data } = await admin
      .from('provider_services')
      .select('category_id')
      .eq('provider_id', SEED.provider.id)
      .limit(1)
      .maybeSingle();
    categoryId = (data as any)?.category_id;
  }
  if (!categoryId) throw new Error('seeded provider has no services — run pnpm db:reset?');

  const { data: booking, error } = await admin
    .from('bookings')
    .insert({
      customer_id: SEED.customer.id,
      category_id: categoryId,
      address_id: SEED.addressId,
      scheduled_at: scheduledAt,
      status: 'pending_match',
      price_pence: 20000,
      vat_pence: 4000,
      total_pence: 24000,
      payment_method: 'cash',
    })
    .select('id')
    .single();
  if (error) throw error;
  const bookingId = (booking as any).id as string;

  const respondsBy = new Date(Date.now() + 10 * 60_000).toISOString();
  const { data: offer, error: offerErr } = await admin
    .from('booking_offers')
    .insert({
      booking_id: bookingId,
      provider_id: overrides.providerId ?? SEED.provider.id,
      rank: 1,
      status: 'pending',
      offered_at: new Date().toISOString(),
      responds_by: respondsBy,
    })
    .select('id')
    .single();
  if (offerErr) throw offerErr;

  return { bookingId, offerId: (offer as any).id };
}

/**
 * An assigned booking for the seeded provider, with matched_at set.
 * Slot +121 days so it never overlaps an offered one.
 */
export async function createAssignedBooking(
  admin: SupabaseClient,
  overrides: Partial<{ providerId: string }> = {},
): Promise<CreatedBooking> {
  const scheduledAt = new Date(Date.now() + 121 * 24 * 60 * 60_000).toISOString();

  let categoryId: string | undefined;
  {
    const { data } = await admin
      .from('provider_services')
      .select('category_id')
      .eq('provider_id', SEED.provider.id)
      .limit(1)
      .maybeSingle();
    categoryId = (data as any)?.category_id;
  }
  if (!categoryId) throw new Error('seeded provider has no services — run pnpm db:reset?');

  const { data: booking, error } = await admin
    .from('bookings')
    .insert({
      customer_id: SEED.customer.id,
      category_id: categoryId,
      address_id: SEED.addressId,
      scheduled_at: scheduledAt,
      status: 'assigned',
      provider_id: overrides.providerId ?? SEED.provider.id,
      matched_at: new Date().toISOString(),
      price_pence: 20000,
      vat_pence: 4000,
      total_pence: 24000,
      payment_method: 'cash',
    })
    .select('id')
    .single();
  if (error) throw error;
  return { bookingId: (booking as any).id as string };
}

export async function deleteBooking(admin: SupabaseClient, bookingId: string): Promise<void> {
  await admin.from('booking_offers').delete().eq('booking_id', bookingId);
  await admin.from('payouts').delete().eq('booking_id', bookingId);
  await admin.from('payments').delete().eq('booking_id', bookingId);
  await admin.from('booking_start_codes').delete().eq('booking_id', bookingId);
  await admin.from('bookings').delete().eq('id', bookingId);
}

/** Ensure seeded provider has the required identity documents so they aren't bounced to /onboarding. */
export async function ensureProviderDocuments(
  admin: SupabaseClient,
  providerId = SEED.provider.id,
): Promise<void> {
  const { data: existing } = await admin
    .from('provider_documents')
    .select('doc_type')
    .eq('provider_id', providerId);

  const docTypes = new Set(((existing as any[]) ?? []).map((d) => d.doc_type));
  // A DBS certificate issued 30 days ago. Without it admin_set_provider_vetting
  // raises dbs_missing_or_expired, so any e2e that approves a provider fails.
  const issuedOn = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const missing = [
    { doc_type: 'id', storage_path: 'seeds/provider-1-id.jpg', issued_on: null, dbs_level: null },
    { doc_type: 'selfie', storage_path: 'seeds/provider-1-selfie.jpg', issued_on: null, dbs_level: null },
    { doc_type: 'dbs', storage_path: 'seeds/provider-1-dbs.pdf', issued_on: issuedOn, dbs_level: 'enhanced' },
  ].filter((d) => !docTypes.has(d.doc_type));

  if (missing.length > 0) {
    const { error } = await admin.from('provider_documents').insert(
      missing.map((m) => ({
        provider_id: providerId,
        doc_type: m.doc_type,
        storage_path: m.storage_path,
        issued_on: m.issued_on,
        dbs_level: m.dbs_level,
      }))
    );
    if (error) {
      console.warn('ensureProviderDocuments insert failed:', error);
    }
  }
}

/** Ensure seeded provider has a recorded location so distance and maps links resolve. */
export async function ensureProviderLocation(
  admin: SupabaseClient,
  providerId = SEED.provider.id,
): Promise<void> {
  const { error } = await admin.from('provider_location').upsert({
    provider_id: providerId,
    lat: 51.5074,
    lng: -0.1278,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('ensureProviderLocation upsert failed:', error);
  }
}

/** The customer-side start code for a job — read straight from the local DB. */
export async function getStartCode(admin: SupabaseClient, bookingId: string): Promise<string> {
  const { data, error } = await admin
    .from('booking_start_codes')
    .select('code')
    .eq('booking_id', bookingId)
    .maybeSingle();
  if (error) throw error;
  const code = (data as any)?.code;
  if (!code) throw new Error(`no start code found for booking ${bookingId}`);
  return String(code).padStart(4, '0');
}

/** The admin action audit rows touching a booking, newest first. */
export async function adminAuditRows(admin: SupabaseClient, bookingId: string) {
  const { data, error } = await admin
    .schema('audit')
    .from('admin_action_logs')
    .select('*')
    .eq('entity_id', bookingId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
