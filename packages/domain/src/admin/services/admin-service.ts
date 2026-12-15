import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * permission -> roles allowed, as requirePermission enforces it server-side.
 *
 * This is one of THREE copies of the admin policy: apps/admin/lib/admin-policy.ts
 * (the UI matrix) and SQL admin_has_permission (RLS projection, namespace
 * manage_* / view_audit_log) are the others. apps/admin/lib/admin-policy-parity.test.ts
 * pins this copy to admin-policy, and packages/db/src/admin-permission-parity.db.test.ts
 * pins the SQL function to both. Change the policy in admin-policy.ts first, then here,
 * then in the migration — the parity tests fail until all three agree.
 */
export const ADMIN_ROLES_BY_PERMISSION: Record<string, string[]> = {
  can_manage_admins: ['super_admin'],
  can_manage_bookings: ['super_admin', 'ops_admin'],
  can_manage_kyc: ['super_admin', 'ops_admin'],
  can_manage_payments: ['super_admin', 'finance_admin'],
  can_manage_promo_codes: ['super_admin', 'finance_admin'],
  can_manage_providers: ['super_admin', 'ops_admin'],
  can_manage_tickets: ['super_admin', 'support_agent'],
  can_manage_users: ['super_admin', 'support_agent'],
  can_view_audit_log: [
    'super_admin',
    'ops_admin',
    'finance_admin',
    'support_agent',
    'analyst',
  ],
};

async function requirePermission(db: SupabaseClient, perm: string): Promise<void> {
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('unauthorized');

  // An aal1 session (correct password, TOTP not yet verified) is a real, reachable
  // state: the admin app's /api/auth/login sets the session cookie before returning
  // mfa_required. Every caller of this helper is an admin operation, so require the
  // same aal2 level the admin middleware and requireAdminRole enforce.
  const { data: assurance, error: assuranceError } =
    await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance.currentLevel !== 'aal2') {
    throw new Error('mfa_required');
  }

  const rolesByPermission = ADMIN_ROLES_BY_PERMISSION;
  const { data: memberships } = await (db as any)
    .from('admin_user_roles')
    .select('admin_roles!inner(code)')
    .eq('user_id', user.id);
  const allowedRoles = rolesByPermission[perm] ?? [perm];
  if (
    !memberships?.some((membership: any) =>
      allowedRoles.includes(membership.admin_roles?.code),
    )
  ) {
    throw new Error('forbidden');
  }
}


export async function getBooking(db: SupabaseClient, bookingId: string) {
  await requirePermission(db, 'can_manage_bookings');
  const { data, error } = await db
    .from('bookings')
    .select('*, addresses(*), payments(*), reviews(*), support_tickets(*)')
    .eq('id', bookingId)
    .single();
  if (error) throw error;
  return data;
}

export async function updateBookingStatus(
  db: SupabaseClient,
  admin: SupabaseClient,
  bookingId: string,
  status: string,
  reason?: string | null,
) {
  await requirePermission(db, 'can_manage_bookings');
  const patch: Record<string, any> = { status };
  const now = new Date().toISOString();
  if (status === 'cancelled') { patch.cancelled_at = now; patch.cancellation_reason = reason ?? null; }
  if (status === 'completed') { patch.completed_at = now; }

  const { error } = await admin.from('bookings').update(patch).eq('id', bookingId);
  if (error) throw error;
}


export async function getProvider(db: SupabaseClient, providerId: string) {
  await requirePermission(db, 'can_manage_providers');
  const { data, error } = await db
    .from('profiles')
    .select('*, provider_services(*), provider_documents(*), availability_slots(*), provider_location(*)')
    .eq('id', providerId)
    .single();
  if (error) throw error;
  return data;
}

export async function listPendingKyc(db: SupabaseClient, reader: SupabaseClient = db) {
  await requirePermission(db, 'can_manage_kyc');
  // profiles.email is granted to service_role only; callers pass a service-role `reader`.
  db = reader;
  // Mirrors apps/admin/app/(app)/kyc/page.tsx — see the note there. 'pending' is
  // the schema default, so it alone would list every abandoned signup alongside
  // real submissions.
  const { data, error } = await db
    .from('profiles')
    .select('id, full_name, email, created_at, provider_documents!inner(id)')
    .eq('role', 'provider')
    .eq('kyc_status', 'pending')
    .eq('registration_completed', true)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getProviderKyc(db: SupabaseClient, providerId: string, reader: SupabaseClient = db) {
  await requirePermission(db, 'can_manage_kyc');
  db = reader;
  const [profile, docs] = await Promise.all([
    db.from('profiles').select('id, full_name, email, kyc_status').eq('id', providerId).eq('role', 'provider').single(),
    db
      .from('provider_documents')
      .select('id, doc_type, storage_path, expires_at, uploaded_at, issued_on, dbs_level, purged_at')
      .eq('provider_id', providerId),
  ]);
  if (profile.error) throw profile.error;
  // Do not fall back to [] here. An RLS denial and a hard Postgres error both
  // arrive as docs.error with docs.data null, and swallowing either renders as
  // "this provider uploaded nothing" — indistinguishable from the truth, on the
  // one screen where getting it wrong means approving unseen KYC.
  if (docs.error) throw docs.error;
  return { profile: profile.data, documents: docs.data ?? [] };
}


export async function updateTicketStatus(
  db: SupabaseClient,
  admin: SupabaseClient,
  ticketId: string,
  status: 'open' | 'in_review' | 'resolved' | 'closed',
) {
  await requirePermission(db, 'can_manage_tickets');
  const patch: Record<string, any> = { status };
  if (status === 'resolved' || status === 'closed') patch.resolved_at = new Date().toISOString();
  if (status === 'open') patch.resolved_at = null;
  const { error } = await admin.from('support_tickets').update(patch).eq('id', ticketId);
  if (error) throw error;
}

export async function assignTicket(
  db: SupabaseClient,
  admin: SupabaseClient,
  ticketId: string,
  assignedTo: string | null,
) {
  await requirePermission(db, 'can_manage_tickets');
  const { data: { user } } = await db.auth.getUser();
  const { error } = await admin
    .from('support_tickets')
    .update({ assigned_to: assignedTo })
    .eq('id', ticketId);
  if (error) throw error;
  // No row-change trigger on support_tickets; log explicitly so the ticket
  // timeline (which reads audit_log by entity_id) shows the handover.
  await admin.from('audit_log').insert({
    actor_id: user?.id ?? null,
    action: assignedTo ? 'ticket.assigned' : 'ticket.unassigned',
    entity_type: 'support_ticket',
    entity_id: ticketId,
    new_data: { assigned_to: assignedTo },
  });
}
