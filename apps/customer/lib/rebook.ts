import { getSupabaseServer } from '@urban-assist/db/server';
import type { HomepageService } from './homepage-data';

/** Booking rows → rail items: newest-first, one card per service, max 6.
    Split out from the query so the dedupe/cap logic is testable without a DB.
    Supabase types embedded joins as object-or-array depending on inference,
    hence the unwrapping. */
export function mapRebookRows(rows: unknown[]): HomepageService[] {
  const seen = new Set<string>();
  const out: HomepageService[] = [];
  for (const row of rows) {
    const raw = (row as { provider_services?: unknown }).provider_services;
    const svc = (Array.isArray(raw) ? raw[0] : raw) as
      | { id: string; title: string; price_pence: number; categories?: unknown }
      | undefined;
    if (!svc?.id || seen.has(svc.id)) continue;
    seen.add(svc.id);
    const cat = (Array.isArray(svc.categories) ? svc.categories[0] : svc.categories) as
      | { slug?: string; name?: string; icon?: string; is_customer_visible?: boolean }
      | undefined;
    // Provider-side categories never render for customers. Absent flag means the
    // caller didn't select it (older rows/tests) — treat that as visible so the
    // pure mapper keeps working against minimal fixtures.
    if (cat?.is_customer_visible === false) continue;
    out.push({
      id: svc.id,
      title: svc.title,
      categorySlug: cat?.slug ?? '',
      categoryName: cat?.name ?? '',
      icon: cat?.icon ?? 'wrench',
      pricePence: svc.price_pence,
    });
    if (out.length === 6) break;
  }
  return out;
}

/** Services this customer has already completed, newest first, for the
    "Book again" rail. Empty for guests — the rail then renders nothing.

    Must NOT go inside getHomepageData's unstable_cache: that cache key is
    shared across every visitor. The home page is force-dynamic, so calling
    this in the page body is fine, and getSupabaseServer memoises getUser
    per request, so the auth read is free after the layout's. */
export async function getRebookServices(): Promise<HomepageService[]> {
  try {
    const db = await getSupabaseServer();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return [];

    // !inner drops rows whose service is gone or deactivated — provider_services
    // RLS is `is_active = true`, so a dead service can't produce a link that
    // would 404 in /book/[serviceId]. RLS also scopes bookings to the owner;
    // the customer_id filter is belt-and-braces.
    const { data } = await db
      .from('bookings')
      .select(
        'provider_service_id, completed_at, provider_services!inner(id, title, price_pence, categories:category_id(slug, name, icon, is_customer_visible))',
      )
      .eq('customer_id', user.id)
      .eq('status', 'completed')
      .not('provider_service_id', 'is', null)
      .order('completed_at', { ascending: false })
      .limit(12);

    return mapRebookRows(data ?? []);
  } catch {
    // A logged-out or degraded read must never break the home page.
    return [];
  }
}
