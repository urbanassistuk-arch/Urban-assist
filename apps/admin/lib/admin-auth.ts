import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { ROLES_BY_PERMISSION, type PermissionKey } from './admin-policy';

export const AUTH_UNAUTHORIZED = 'unauthorized';
export const AUTH_MFA_REQUIRED = 'mfa_required';
export const AUTH_FORBIDDEN = 'forbidden';

export function getAuthErrorStatus(e: unknown): 401 | 403 | null {
  const message =
    e instanceof Error
      ? e.message
      : typeof e === 'string'
        ? e
        : typeof e === 'object' && e !== null && typeof (e as { message?: unknown }).message === 'string'
          ? (e as { message: string }).message
          : null;
  if (message === AUTH_UNAUTHORIZED || message === AUTH_MFA_REQUIRED) return 401;
  if (message === AUTH_FORBIDDEN) return 403;
  return null;
}

export async function requireAdminPermission(permission: string) {
  // Single policy source: lib/admin-policy.ts. A second hardcoded map here
  // drifted from it silently — permission checks and the /staff matrix must agree.
  return requireAdminRole(ROLES_BY_PERMISSION[permission as PermissionKey] ?? [permission]);
}

export async function requireAdminRole(allowedRoles?: readonly string[]) {
  const sessionDb = await getSupabaseServer();
  const {
    data: { user },
  } = await sessionDb.auth.getUser();
  if (!user) throw new Error('unauthorized');

  const { data: assurance, error: assuranceError } =
    await sessionDb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance.currentLevel !== 'aal2') {
    throw new Error('mfa_required');
  }

  const db = createServiceRole();
  const { data, error } = await (db as any)
    .from('admin_user_roles')
    .select('admin_roles!inner(code)')
    .eq('user_id', user.id);

  if (error) throw new Error('forbidden');

  const roles = (data ?? [])
    .map((membership: any) => membership.admin_roles?.code)
    .filter((role: unknown): role is string => typeof role === 'string');

  if (
    roles.length === 0 ||
    (allowedRoles?.length && !allowedRoles.some((role) => roles.includes(role)))
  ) {
    throw new Error('forbidden');
  }

  return { db, user, roles };
}
