import * as Sentry from '@sentry/nextjs';
import { getRequestContext } from './request-context';

// One way to write audit.admin_action_logs (PR2). Every admin mutation used to
// call rpc('append_admin_action_log') by hand — ~25 copies that disagreed on
// whether to pass a role code, an IP, or anything on failure. This helper:
//   - lets the RPC pick the actor's highest role (p_actor_role_code null →
//     super_admin > ops > finance > support > analyst), so no caller passes
//     roles[0] and records whichever role happened to sort first;
//   - takes the request when there is one so IP/UA land in the row;
//   - never throws. An audit write failing must not roll back the action it
//     describes, but it must not vanish either: it goes to Sentry + stderr.
// Returns the new row id, or null when the write failed.

export type AuditActor = { id: string };

export type AuditInput = {
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Any JSON-serialisable object; stored as jsonb. */
  context?: object;
  /** Route handlers pass the Request; server actions can pass { headers: await headers() }. */
  request?: { headers: Headers } | null;
};

type AuditDb = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }> };

export async function logAdminAction(
  db: unknown,
  actor: AuditActor,
  input: AuditInput,
): Promise<number | null> {
  const ctx = input.request ? getRequestContext(input.request as Request) : null;
  try {
    const { data, error } = await (db as AuditDb).rpc('append_admin_action_log', {
      p_actor_user_id: actor.id,
      p_actor_role_code: null,
      p_action_type: input.action,
      p_entity_type: input.entityType,
      p_entity_id: input.entityId ?? null,
      p_context: input.context ?? {},
      p_ip_address: ctx?.ipAddress ?? null,
      p_user_agent: ctx?.userAgent ?? null,
    });
    if (error) throw new Error(error.message);
    return typeof data === 'number' ? data : Number(data) || null;
  } catch (err) {
    Sentry.captureException(err, {
      tags: { audit_action: input.action },
      extra: { entity_type: input.entityType, entity_id: input.entityId ?? null },
    });
    console.error('[admin-audit] write failed', input.action, err instanceof Error ? err.message : err);
    return null;
  }
}
