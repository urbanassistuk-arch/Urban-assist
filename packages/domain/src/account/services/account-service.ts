import type { SupabaseClient } from '@supabase/supabase-js';

const ACTIVE_BOOKING_STATUSES = ['assigned', 'on_the_way', 'arrived', 'in_progress'];

/**
 * Gather everything the platform holds about one user, for GDPR data-access
 * (Article 15). Reads go through the caller's RLS-scoped client, so a user can
 * only ever export their own rows.
 */
export async function exportUserData(db: SupabaseClient, userId: string) {
  const [
    profile,
    addresses,
    customerBookings,
    providerBookings,
    reviewsAuthored,
    messages,
    wallet,
    providerServices,
    providerDocuments,
    providerLocation,
    payouts,
  ] = await Promise.all([
    db.from('profiles').select('*').eq('id', userId).maybeSingle(),
    db.from('addresses').select('*').eq('profile_id', userId),
    db.from('bookings').select('*').eq('customer_id', userId),
    db.from('bookings').select('*').eq('provider_id', userId),
    db.from('reviews').select('*').eq('author_id', userId),
    db.from('messages').select('*').eq('sender_id', userId),
    db.from('wallet_ledger').select('*').eq('profile_id', userId),
    db.from('provider_services').select('*').eq('provider_id', userId),
    db.from('provider_documents').select('*').eq('provider_id', userId),
    db.from('provider_location').select('*').eq('provider_id', userId),
    db.from('payouts').select('*').eq('provider_id', userId),
  ]);

  return {
    exported_at: new Date().toISOString(),
    user_id: userId,
    profile: profile.data ?? null,
    addresses: addresses.data ?? [],
    bookings_as_customer: customerBookings.data ?? [],
    bookings_as_provider: providerBookings.data ?? [],
    reviews_written: reviewsAuthored.data ?? [],
    messages_sent: messages.data ?? [],
    wallet_ledger: wallet.data ?? [],
    provider_services: providerServices.data ?? [],
    provider_documents: providerDocuments.data ?? [],
    provider_location: providerLocation.data ?? [],
    payouts: payouts.data ?? [],
  };
}

/**
 * Right-to-erasure (Article 17). Blocks deletion while the user has open
 * obligations, atomically anonymises contact details in Postgres while retaining
 * six-year tax/VAT/booking/review records (without contact details), cleans up
 * personal storage files, and removes the auth user. `admin` must be a
 * service-role client.
 */
export async function deleteUserAccount(
  _db: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error: rpcError } = await (admin as any).rpc('anonymise_user_account', {
    p_user_id: userId,
  });
  if (rpcError) {
    console.error('[account] anonymise_user_account failed:', rpcError);
    return { ok: false, reason: 'Account cannot be deleted right now. Please contact support.' };
  }

  const outcome = data as { ok?: boolean; reason?: string } | null;
  if (!outcome?.ok) {
    return {
      ok: false,
      reason: outcome?.reason ?? 'Account cannot be deleted right now.',
    };
  }

  for (const bucket of ['avatars', 'provider_documents'] as const) {
    try {
      // Aikido 24.1: list() pages at 100. Removing shifts the listing, so re-read the first
      // page until it comes back empty (bounded, in case a remove silently fails).
      for (let round = 0; round < 50; round++) {
        const { data: objects } = await admin.storage.from(bucket).list(userId, { limit: 100 });
        const paths = (objects ?? [])
          .map((obj: { name?: string }) => obj.name)
          .filter((name: string | undefined): name is string => Boolean(name))
          .map((name) => `${userId}/${name}`);
        if (paths.length === 0) break;
        await admin.storage.from(bucket).remove(paths);
        if (paths.length < 100) break;
      }
    } catch {
      // Best-effort storage cleanup; auth deletion must proceed once DB PII is scrubbed.
    }
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
