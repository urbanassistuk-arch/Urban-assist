// Build-time guard: this module reads REVALIDATE_SECRET — never import from client code.
import 'server-only';
import { customerAppUrl } from './customer-app-url';

export type CustomerCacheTag = 'catalog-tree' | 'homepage-data' | 'chef-social-proof' | 'platform-settings';

// Tell the customer deployment to drop its data-cache entries (PR3). Fire-and-
// forget by contract: every tagged cache also has a TTL (30-300 s), so a
// missed call degrades to "a few minutes late", never to stale forever. The
// admin write that triggered it has already committed; this must not undo it.
export async function revalidateCustomer(
  tags: CustomerCacheTag[],
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return { ok: false, reason: 'revalidate_not_configured' };
  try {
    const res = await fetch(customerAppUrl('/api/revalidate'), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${secret}` },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'fetch_failed' };
  }
}
