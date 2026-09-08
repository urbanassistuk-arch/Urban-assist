export interface JobItem {
  id: string;
  status: string;
  scheduled_at: string;
  short_code?: string;
  price_pence?: number;
  total_pence?: number;
  category?: { name?: string } | null;
  address?: {
    line1?: string;
    postcode?: string;
    lat?: number;
    lng?: number;
  } | null;
  [key: string]: unknown;
}

const ACTIVE_STATUSES = new Set(['on_the_way', 'arrived', 'in_progress']);

/**
 * Pure helper to pick the next relevant job for today:
 * 1. An active job (on_the_way / arrived / in_progress) first (earliest scheduled if multiple)
 * 2. Else earliest assigned with scheduled_at >= now
 * 3. Else earliest overdue assigned (scheduled_at < now)
 * 4. Else null
 */
export function nextJob<T extends JobItem>(
  jobs: T[],
  nowInput: Date | string | number = new Date(),
): T | null {
  if (!jobs || jobs.length === 0) return null;

  const nowTime = new Date(nowInput).getTime();

  // Sort ascending by scheduled_at
  const sorted = [...jobs].sort(
    (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
  );

  // 1. Active job first
  const active = sorted.find((j) => ACTIVE_STATUSES.has(j.status));
  if (active) return active;

  // 2. Earliest assigned with scheduled_at >= now
  const upcomingAssigned = sorted.find(
    (j) => j.status === 'assigned' && new Date(j.scheduled_at).getTime() >= nowTime,
  );
  if (upcomingAssigned) return upcomingAssigned;

  // 3. Earliest overdue assigned
  const overdueAssigned = sorted.find(
    (j) => j.status === 'assigned' && new Date(j.scheduled_at).getTime() < nowTime,
  );
  if (overdueAssigned) return overdueAssigned;

  // 4. Null on empty / completed-only / cancelled-only
  return null;
}
