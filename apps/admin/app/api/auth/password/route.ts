import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';

import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { adminPasswordRateLimit, rateLimited } from '@urban-assist/integrations/redis';
import { readJson, safeRouteError, userFacingError } from '@urban-assist/utils';
import { requireAdminRole } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { ROLE_OPTIONS } from '../../../../lib/admin-policy';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(12).max(128),
});

export async function POST(request: Request) {
  // Full admin + aal2 gate. A bare getUser() here let an MFA-stalled session
  // (aal1 cookie set by /api/auth/login before TOTP verify) rotate the password.
  let actor: { id: string };
  try {
    const { user } = await requireAdminRole(ROLE_OPTIONS.map((r) => r.code));
    actor = user;
  } catch (e: unknown) {
    const message = safeRouteError(e, 'unauthorized');
    const status = message === 'forbidden' ? 403 : 401;
    return NextResponse.json({ error: message }, { status });
  }

  const rlRes = await adminPasswordRateLimit().limit(actor.id);
  if (!rlRes.success) {
    return rateLimited(rlRes, 'Too many attempts — try again in a few minutes.');
  }

  const json = await readJson(request);
  if (!json.ok) return json.response;
  const parsed = BodySchema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'New password must be at least 12 characters.' },
      { status: 400 },
    );
  }

  const { currentPassword, newPassword } = parsed.data;
  if (currentPassword === newPassword) {
    return NextResponse.json(
      { error: 'New password must be different from the current password.' },
      { status: 400 },
    );
  }

  const sessionDb = await getSupabaseServer();
  const {
    data: { user },
  } = await sessionDb.auth.getUser();
  if (!user?.email || user.id !== actor.id) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // Confirm caller still knows the current password — on a THROWAWAY client.
  // Doing this on sessionDb replaced the aal2 cookie with a fresh aal1 session,
  // silently logging the admin out on their next navigation.
  const throwaway = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { error: verifyError } = await throwaway.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (verifyError) {
    return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 403 });
  }
  await throwaway.auth.signOut().catch(() => {});

  const { error: updateError } = await sessionDb.auth.updateUser({ password: newPassword });
  if (updateError) {
    console.error('[admin/auth/password] update failed:', updateError);
    return NextResponse.json(
      { error: userFacingError(updateError, 'Unable to update password.') },
      { status: 400 },
    );
  }

  // Best-effort audit (logAdminAction never throws) — a password change is a
  // trust-boundary event, but a failed audit must not roll it back.
  await logAdminAction(createServiceRole(), user, {
    action: 'PASSWORD_CHANGE',
    entityType: 'admin_user',
    entityId: user.id,
    context: { via: 'self_serve' },
    request,
  });

  return NextResponse.json({ ok: true });
}
