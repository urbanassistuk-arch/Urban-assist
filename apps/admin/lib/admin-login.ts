import { createServiceRole } from '@urban-assist/db/server';
import { logAdminAction } from './admin-audit';

export async function getAdminMembership(userId: string) {
  const db = createServiceRole();
  const { data, error } = await (db as any)
    .from('admin_user_roles')
    .select('admin_roles!inner(code)')
    .eq('user_id', userId);

  if (error || !data?.length) throw new Error('admin_access_required');
  return {
    db,
    roleCode: data[0]?.admin_roles?.code as string,
  };
}

export async function auditAdminLogin(userId: string, request: Request) {
  const { db } = await getAdminMembership(userId);
  await logAdminAction(db, { id: userId }, {
    action: 'ADMIN_LOGIN',
    entityType: 'admin_session',
    context: { assurance_level: 'aal2' },
    request,
  });
}

// Session-lifecycle events that previously left no trace (PR2). Both are
// best-effort: a non-admin caller makes the RPC raise, and the helper swallows it.
export async function auditAdminSessionEvent(
  userId: string,
  action: 'ADMIN_MFA_FAILED' | 'ADMIN_LOGOUT',
  request: Request,
  context: Record<string, unknown> = {},
) {
  await logAdminAction(createServiceRole(), { id: userId }, {
    action,
    entityType: 'admin_session',
    context,
    request,
  });
}

