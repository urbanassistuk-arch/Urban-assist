import { z } from 'zod';

// Admin-composed notifications (PR4). Everything lands in public.notifications
// as type 'admin.message' with payload {title, body, link?}: the existing
// notification-dispatch edge function pushes it (25/min, so a large broadcast
// drains over minutes) and both apps already render payload.title/body/link.

export const MESSAGE_LIMITS = { title: 120, body: 1000, link: 300 } as const;

export const MessageSchema = z.object({
  title: z.string().trim().min(1).max(MESSAGE_LIMITS.title),
  body: z.string().trim().min(1).max(MESSAGE_LIMITS.body),
  // In-app path only: a notification must never deep-link off-site.
  link: z
    .string()
    .trim()
    .max(MESSAGE_LIMITS.link)
    // Aikido 25: browsers treat '\' as '/' and strip tabs/newlines, so '/\evil.com' went off-site.
    // eslint-disable-next-line no-control-regex -- rejecting control chars is the point
    .regex(/^\/(?![/\\])[^\\\s\x00-\x1f]*$/, 'Must be an in-app path like /bookings')
    .optional()
    .or(z.literal('').transform(() => undefined)),
});
export type AdminMessage = z.infer<typeof MessageSchema>;

// Mirrors admin_broadcast_recipients(): every key optional, AND-combined,
// blocked accounts always excluded. Kept as plain JSON on purpose — no saved
// segments, no builder UI.
export const SegmentSchema = z.object({
  role: z.enum(['customer', 'provider']).optional(),
  kyc_status: z.enum(['pending', 'approved', 'rejected']).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  has_booking_since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type Segment = z.infer<typeof SegmentSchema>;

/** Form values ('' = unset) → segment JSON the SQL resolver understands. */
export function segmentFromForm(raw: Record<string, FormDataEntryValue | null | undefined>): Segment {
  const pick = (k: string) => {
    const v = raw[k];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
  };
  const candidate = {
    role: pick('role'),
    kyc_status: pick('kyc_status'),
    city: pick('city'),
    has_booking_since: pick('has_booking_since'),
  };
  return SegmentSchema.parse(candidate);
}

export function describeSegment(segment: Segment): string {
  const parts: string[] = [];
  parts.push(segment.role === 'customer' ? 'Customers' : segment.role === 'provider' ? 'Providers' : 'Everyone');
  if (segment.kyc_status) parts.push(`KYC ${segment.kyc_status}`);
  if (segment.city) parts.push(`in ${segment.city}`);
  if (segment.has_booking_since) parts.push(`booked since ${segment.has_booking_since}`);
  return parts.join(' · ');
}

type Db = any;

export async function sendAdminNotification(
  db: Db,
  profileId: string,
  message: AdminMessage,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { data, error } = await db
    .from('notifications')
    .insert({
      profile_id: profileId,
      type: 'admin.message',
      payload: { title: message.title, body: message.body, ...(message.link ? { link: message.link } : {}) },
    })
    .select('id')
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, id: data.id as string };
}

export async function countBroadcastRecipients(db: Db, segment: Segment): Promise<number> {
  const { data, error } = await db.rpc('admin_broadcast_recipients', { p_segment: segment });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data.length : 0;
}

export async function createAndEnqueueBroadcast(
  db: Db,
  actorId: string,
  message: AdminMessage,
  segment: Segment,
): Promise<{ ok: true; id: string; recipients: number } | { ok: false; error: string }> {
  const { data: created, error: insertErr } = await db
    .from('admin_broadcasts')
    .insert({
      title: message.title,
      body: message.body,
      link: message.link ?? null,
      segment,
      created_by: actorId,
    })
    .select('id')
    .single();
  if (insertErr) return { ok: false, error: insertErr.message };

  const { data: count, error: enqueueErr } = await db.rpc('admin_enqueue_broadcast', {
    p_broadcast_id: created.id,
  });
  if (enqueueErr) return { ok: false, error: enqueueErr.message };
  return { ok: true, id: created.id as string, recipients: Number(count ?? 0) };
}

export type BroadcastRow = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  segment: Segment;
  created_at: string;
  enqueued_at: string | null;
  recipient_count: number | null;
  delivery: { sent: number; pending: number; failed: number };
};

// ponytail: last 50 broadcasts, one rollup call; a Pager if the list ever matters.
export async function listBroadcasts(db: Db): Promise<BroadcastRow[]> {
  const { data: rows, error } = await db
    .from('admin_broadcasts')
    .select('id, title, body, link, segment, created_at, enqueued_at, recipient_count')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  const ids = (rows ?? []).map((r: { id: string }) => r.id);
  const delivery = new Map<string, BroadcastRow['delivery']>();
  if (ids.length) {
    const { data: agg } = await db.rpc('admin_broadcast_delivery', { p_broadcast_ids: ids });
    for (const a of (agg ?? []) as { broadcast_id: string; delivery_status: string; n: number }[]) {
      const cur = delivery.get(a.broadcast_id) ?? { sent: 0, pending: 0, failed: 0 };
      const n = Number(a.n);
      if (a.delivery_status === 'sent') cur.sent += n;
      else if (a.delivery_status === 'failed') cur.failed += n;
      else cur.pending += n; // pending + processing
      delivery.set(a.broadcast_id, cur);
    }
  }
  return (rows ?? []).map((r: Omit<BroadcastRow, 'delivery'>) => ({
    ...r,
    segment: SegmentSchema.catch({}).parse(r.segment ?? {}),
    delivery: delivery.get(r.id) ?? { sent: 0, pending: 0, failed: 0 },
  }));
}
