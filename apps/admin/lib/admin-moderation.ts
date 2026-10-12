import type { SupabaseClient } from '@supabase/supabase-js';
import { logAdminAction } from './admin-audit';
import { revalidateCustomer } from './customer-revalidate';

// Review moderation + user reports (PR9, module 14). Hiding never deletes:
// the booking keeps its review, the public read policy and the rating
// aggregate simply ignore it.

type Db = any;
type Actor = { id: string };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; status: number };

export async function setReviewHidden(
  db: Db,
  actor: Actor,
  input: { reviewId: string; hidden: boolean; reason: string; request?: Request | null },
): Promise<Result<{ target_id: string }>> {
  const { data: review, error: readErr } = await db
    .from('reviews')
    .select('id, target_id, hidden_at')
    .eq('id', input.reviewId)
    .maybeSingle();
  if (readErr) return { ok: false, error: readErr.message, status: 400 };
  if (!review) return { ok: false, error: 'review_not_found', status: 404 };
  if (Boolean(review.hidden_at) === input.hidden) return { ok: true, target_id: review.target_id };

  const { error } = await db
    .from('reviews')
    .update(
      input.hidden
        ? { hidden_at: new Date().toISOString(), hidden_by: actor.id, hidden_reason: input.reason }
        : { hidden_at: null, hidden_by: null, hidden_reason: null },
    )
    .eq('id', review.id);
  if (error) return { ok: false, error: error.message, status: 400 };

  await logAdminAction(db, actor, {
    action: input.hidden ? 'REVIEW_HIDE' : 'REVIEW_UNHIDE',
    entityType: 'review',
    entityId: review.id,
    context: { target_id: review.target_id, reason: input.reason },
    request: input.request ?? null,
  });
  // The home page's review strip + JSON-LD are cached; drop them now.
  void revalidateCustomer(['homepage-data']);
  return { ok: true, target_id: review.target_id };
}

export const REPORT_TARGETS = ['review', 'message', 'profile'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];
export const REPORT_OUTCOMES = ['resolved', 'dismissed'] as const;

export interface UserReportRow {
  id: string;
  reporter_id: string;
  reporter_name: string | null;
  target_type: ReportTarget;
  target_id: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

// ponytail: open queue first, newest 200; a Pager when the queue outgrows a screen.
export async function listUserReports(
  db: SupabaseClient,
  status: 'open' | 'resolved' | 'dismissed' | 'all' = 'open',
): Promise<UserReportRow[]> {
  let q: any = db
    .from('user_reports')
    .select('id, reporter_id, target_type, target_id, reason, status, resolution, resolved_by, resolved_at, created_at, reporter:profiles!user_reports_reporter_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (status !== 'all') q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id,
    reporter_id: r.reporter_id,
    reporter_name: r.reporter?.full_name ?? null,
    target_type: r.target_type,
    target_id: r.target_id,
    reason: r.reason,
    status: r.status,
    resolution: r.resolution ?? null,
    resolved_by: r.resolved_by ?? null,
    resolved_at: r.resolved_at ?? null,
    created_at: r.created_at,
  }));
}

export async function resolveUserReport(
  db: Db,
  actor: Actor,
  input: { reportId: string; outcome: 'resolved' | 'dismissed'; resolution: string; request?: Request | null },
): Promise<Result> {
  const { data: report } = await db
    .from('user_reports')
    .select('id, status, target_type, target_id')
    .eq('id', input.reportId)
    .maybeSingle();
  if (!report) return { ok: false, error: 'report_not_found', status: 404 };
  if (report.status !== 'open') return { ok: false, error: 'report_already_closed', status: 409 };
  const { error } = await db
    .from('user_reports')
    .update({
      status: input.outcome,
      resolution: input.resolution,
      resolved_by: actor.id,
      resolved_at: new Date().toISOString(),
    })
    .eq('id', report.id)
    .eq('status', 'open');
  if (error) return { ok: false, error: error.message, status: 400 };
  await logAdminAction(db, actor, {
    action: 'REPORT_RESOLVE',
    entityType: 'user_report',
    entityId: report.id,
    context: { outcome: input.outcome, target_type: report.target_type, target_id: report.target_id, resolution: input.resolution },
    request: input.request ?? null,
  });
  return { ok: true };
}
