import { unstable_cache } from 'next/cache';
import { createAnonServer, createServiceRole } from '@urban-assist/db/server';
import { getAllServices, getCatalogTree } from './catalog';
import { reviewAuthorName, reviewBody } from './review-display';

/* Icon resolution lives in the central taxonomy (services-data.ts) so the
   homepage and the /services pages share one source of truth. */
export { getCategoryIcon } from './services-data';

/* ── Types ──────────────────────────────────────────────── */

export interface HomepageCategory {
  id: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  minPricePence: number;
  maxPricePence: number;
  sortOrder: number;
  color?: string;
}

/** Review bodies from the booking flow may end with a "[Stood out: A, B]"
    trait suffix. Raw, it reads as leaked markup inside a customer quote —
    strip it so quotes read naturally (UC-style card, no chip pills). */
export function splitReviewTraits(raw: string): string {
  return reviewBody(raw);
}

export interface HomepageReview {
  id: string;
  authorName: string;
  location: string;
  rating: number;
  comment: string;
  avatarUrl?: string;
}

export interface HomepageService {
  id: string;
  title: string;
  categorySlug: string;
  categoryName: string;
  icon: string;
  pricePence: number;
  /** Set when the row resolves to a catalogue SKU, so cards can deep-link to
      /services/[category]/[subcategory]/[service] instead of the category. */
  subcategorySlug?: string;
  slug?: string;
  providerName?: string;
  rating?: number;
  reviewCount?: number;
}

export interface HomepagePro {
  id: string;
  name: string;
  avatarUrl?: string;
  ratingAvg: number;
  ratingCount: number;
  location?: { lat: number; lng: number };
  /** Backed by profiles.dbs_verified_until, which only an admin approval writes.
      Carried on the row rather than assumed from the query filter: the card used
      to print "Vetted" unconditionally and was only truthful because fetchTopPros
      happened to pre-filter. Any other caller of that card would have lied. */
  dbsChecked: boolean;
}

export interface HomepageData {
  categories: HomepageCategory[];
  reviews: HomepageReview[];
  /** True when reviews came from the live DB — structured data (JSON-LD) is
      only emitted for real reviews, never for the demo fallbacks. */
  reviewsAreReal: boolean;
  trending: HomepageService[];
  mostBooked: HomepageService[];
  topPros: HomepagePro[];
  promoCode: { code: string; discountType: string; discountValue: number } | null;
}

/* ── Static fallback data (demo, DB empty) ──────────────── */
// Fallback reviews carry the local avatar slots (images/people/avatar-0N.webp)
// so the designer's files light up testimonials immediately; a missing file
// degrades to the initials circle via ReviewAvatar's mount probe.

const FALLBACK_REVIEWS: HomepageReview[] = [
  { id: 'r1', authorName: 'Sarah M.', location: 'London', rating: 5, comment: 'The cleaning service was outstanding. Professional, punctual, and they left my flat spotless.', avatarUrl: '/images/people/avatar-01.webp' },
  { id: 'r2', authorName: 'James K.', location: 'Croydon', rating: 5, comment: 'Had my washing machine repaired within 2 hours of booking. Fair price too.', avatarUrl: '/images/people/avatar-02.webp' },
  { id: 'r3', authorName: 'Priya R.', location: 'Reading', rating: 4, comment: 'Great service for AC installation. Slight delay but they communicated well.', avatarUrl: '/images/people/avatar-03.webp' },
  { id: 'r4', authorName: 'Tomasz W.', location: 'Kingston', rating: 5, comment: 'Gardener turned our overgrown mess into a proper lawn in one visit. Booked a repeat on the spot.', avatarUrl: '/images/people/avatar-04.webp' },
  { id: 'r5', authorName: 'Aisha B.', location: 'Brighton', rating: 4, comment: 'Locksmith arrived within the hour after we were locked out. Clear pricing, no drama.', avatarUrl: '/images/people/avatar-05.webp' },
  { id: 'r6', authorName: 'Daniel O.', location: 'Watford', rating: 5, comment: 'Two rooms painted over a weekend, edges crisp and everything covered up properly.', avatarUrl: '/images/people/avatar-06.webp' },
  { id: 'r7', authorName: 'Elena N.', location: 'Richmond', rating: 5, comment: 'Plumber sorted out our leaking radiator quickly and explained everything clearly. Spotless clean-up.', avatarUrl: '/images/people/avatar-07.webp' },
  { id: 'r8', authorName: 'Marcus T.', location: 'Bromley', rating: 5, comment: 'Carpentry work on our alcove shelving was top tier. On time, polite, and finished ahead of schedule.', avatarUrl: '/images/people/avatar-08.webp' },
];

// Chef on Demand is quote-based (no SKU, no honest "from" price) and already
// has its own banner on both home trees, so it never appears in a rail.
const CHEF_SLUG = 'chef-on-demand';

const FALLBACK_TRENDING: HomepageService[] = [
  { id: 't2', title: 'Full Home Deep Cleaning', categorySlug: 'cleaning', categoryName: 'Home cleaning', icon: 'sparkles', pricePence: 8000 },
  { id: 't3', title: 'Washing Machine Repair', categorySlug: 'appliance-repair', categoryName: 'Appliance repair', icon: 'settings', pricePence: 5500 },
  { id: 't4', title: 'AC Service & Repair', categorySlug: 'electrical', categoryName: 'Electrical', icon: 'zap', pricePence: 6500 },
  { id: 't5', title: 'Bathroom Waterproofing & Tiling', categorySlug: 'painting', categoryName: 'Painting & decor', icon: 'paintbrush', pricePence: 12000 },
  { id: 't6', title: 'Emergency Pipe Leak Repair', categorySlug: 'plumbing', categoryName: 'Plumbing', icon: 'wrench', pricePence: 7500 },
  { id: 't7', title: 'Garden Maintenance & Lawn Care', categorySlug: 'gardening', categoryName: 'Gardening', icon: 'leaf', pricePence: 4500 },
  { id: 't8', title: 'Emergency Lockout & Rekeying', categorySlug: 'locksmith', categoryName: 'Locksmith', icon: 'lock', pricePence: 8500 },
];

const FALLBACK_MOST_BOOKED: HomepageService[] = [
  { id: 'm1', title: 'Bathroom Deep Cleaning', categorySlug: 'cleaning', categoryName: 'Home cleaning', icon: 'sparkles', pricePence: 39900 },
  { id: 'm2', title: 'AC Jet Max Service', categorySlug: 'electrical', categoryName: 'Electrical', icon: 'zap', pricePence: 49900 },
  { id: 'm3', title: 'Full Home Cleaning', categorySlug: 'cleaning', categoryName: 'Home cleaning', icon: 'sparkles', pricePence: 59900 },
];

/* ── Fetch functions ────────────────────────────────────── */

async function fetchCategories(): Promise<HomepageCategory[]> {
  const tree = await getCatalogTree();
  return tree.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    icon: c.icon,
    description: c.description,
    minPricePence: c.minPricePence,
    maxPricePence: c.maxPricePence,
    sortOrder: c.sortOrder,
    color: c.color,
  }));
}

/** Fewer real reviews than this and the rail shows the demo set alone. A rail
    that mixed one real "Test U." with seven fallback authors presented the
    fallbacks as genuine — the sets are never combined. */
const MIN_REAL_REVIEWS = 3;
const HOMEPAGE_DB_TIMEOUT_MS = 3000;

async function fetchReviews(): Promise<{ reviews: HomepageReview[]; real: boolean }> {
  try {
    const db = createAnonServer({ timeoutMs: HOMEPAGE_DB_TIMEOUT_MS });
    const { data } = await db
      .from('reviews')
      .select('id, rating, comment, author_id, target_id, created_at')
      .eq('direction', 'customer_to_provider')
      // Explicit here: this read may run through the service role, which
      // bypasses the public policy that hides moderated reviews (PR9). The
      // strip and its JSON-LD must never carry a hidden review.
      .is('hidden_at', null)
      .order('created_at', { ascending: false })
      .limit(8);

    if (data && data.length > 0) {
      const authorIds = [
        ...new Set(
          data
            .map((r) => r.author_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ];
      // Review authors are customers, and anon RLS only exposes provider
      // profiles — the anon lookup returns nothing and every review rendered
      // as "Verified Customer · UK". Service role reads the display fields;
      // the full name is reduced to "First L." HERE, server-side (the same
      // reviewAuthorName the provider profile uses), so the raw name never
      // reaches the page payload.
      // NB: profiles has no city column — the old select named one, so the
      // whole lookup errored and every author fell back to the generic label.
      const { data: profiles } = authorIds.length
        ? await createServiceRole({ timeoutMs: HOMEPAGE_DB_TIMEOUT_MS })
            .from('profiles')
            .select('id, full_name, avatar_url')
            .in('id', authorIds)
        : { data: [] };

      const profileMap = new Map(
        (profiles ?? []).map((p) => [
          p.id,
          {
            name: reviewAuthorName(p.full_name),
            avatarUrl: p.avatar_url ?? undefined,
          },
        ]),
      );

      const reviewsFromDb: HomepageReview[] = data.map((r) => {
        const author = r.author_id ? profileMap.get(r.author_id) : undefined;
        return {
          id: r.id,
          authorName: author?.name ?? 'Verified customer',
          location: 'UK',
          rating: r.rating,
          comment: splitReviewTraits(r.comment ?? ''),
          avatarUrl: author?.avatarUrl,
        };
      });

      if (reviewsFromDb.length >= MIN_REAL_REVIEWS) {
        return { reviews: reviewsFromDb, real: true };
      }
    }
  } catch {
    // fallback
  }
  return { reviews: FALLBACK_REVIEWS, real: false };
}

/** provider_services.sku_id → the slugs a detail-page link needs. Resolved
    from the cached catalogue tree, so it costs no extra query. */
async function skuLinks(): Promise<Map<string, { subcategorySlug: string; slug: string }>> {
  const flat = await getAllServices();
  return new Map(flat.map((s) => [s.id, { subcategorySlug: s.subcategorySlug, slug: s.slug }]));
}

type ProviderServiceRow = {
  id: string;
  title: string;
  price_pence: number;
  sku_id: string | null;
  categories: { slug?: string; name?: string; icon?: string } | { slug?: string; name?: string; icon?: string }[] | null;
};

function toHomepageService(
  s: ProviderServiceRow,
  links: Map<string, { subcategorySlug: string; slug: string }>,
): HomepageService {
  const categoryData = Array.isArray(s.categories) ? s.categories[0] : s.categories;
  const link = s.sku_id ? links.get(s.sku_id) : undefined;
  return {
    id: s.id,
    title: s.title,
    categorySlug: categoryData?.slug ?? '',
    categoryName: categoryData?.name ?? '',
    icon: categoryData?.icon ?? 'wrench',
    pricePence: s.price_pence,
    ...(link ?? {}),
  };
}

  async function fetchServiceHighlights(): Promise<{
    trending: HomepageService[];
    mostBooked: HomepageService[];
  }> {
    try {
      const db = createAnonServer({ timeoutMs: HOMEPAGE_DB_TIMEOUT_MS });
      const [{ data }, links] = await Promise.all([
        db
          .from('provider_services')
          .select('id, title, price_pence, sku_id, category_id, categories:category_id(slug,name,icon)')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(8),
        skuLinks(),
      ]);

      if (data && data.length > 0) {
        const mapped = data
          .map((s) => toHomepageService(s as ProviderServiceRow, links))
          .filter((s) => s.categorySlug !== CHEF_SLUG);

        // ponytail: same service from several providers arrives as duplicate titles;
        // dedupe here or the pad-to-8 below counts rows the card grid will collapse.
      const unique = mapped.filter(
          (s, i, a) => a.findIndex((o) => o.title.trim().toLowerCase() === s.title.trim().toLowerCase()) === i,
        );

        let trending = unique;
        if (unique.length < 8) {
          const seenCategories = new Set(unique.map((s) => s.categorySlug));
          const extras = FALLBACK_TRENDING.filter((f) => !seenCategories.has(f.categorySlug));
          trending = [...unique, ...extras].slice(0, 8);
        }

        const mostBooked = data
          .slice(0, 6)
          .map((s) => toHomepageService(s as ProviderServiceRow, links))
          .filter((s) => s.categorySlug !== CHEF_SLUG);

        return { trending, mostBooked };
      }
    } catch {
      // fallback
    }
    return { trending: FALLBACK_TRENDING, mostBooked: FALLBACK_MOST_BOOKED };
  }

  async function fetchTopPros(): Promise<HomepagePro[]> {
    // Real providers only — no fallback list. The section renders nothing until
    // approved pros with reviews exist; a fabricated pro on a trust surface is
    // worse than an absent section.
    try {
      // Service role: #97 revoked anon SELECT on provider_location (a pro's live
      // lat/lng is not a pre-auth surface), and an embedded join against a
      // revoked table fails the whole query rather than returning nulls.
      const db = createServiceRole({ timeoutMs: HOMEPAGE_DB_TIMEOUT_MS });
      const { data } = await db
        .from('profiles')
        .select('id, full_name, avatar_url, rating_avg, rating_count, dbs_verified_until, location:provider_location(lat,lng)')
        .eq('role', 'provider')
        .eq('kyc_status', 'approved')
        .gt('rating_count', 0)
        .order('rating_avg', { ascending: false })
        .order('rating_count', { ascending: false })
        .limit(6);

      if (data && data.length > 0) {
        return data.map((p) => ({
          id: p.id,
          name: p.full_name ?? 'Urban Assist pro',
          avatarUrl: p.avatar_url ?? undefined,
          ratingAvg: Number(p.rating_avg) || 0,
          ratingCount: p.rating_count ?? 0,
          dbsChecked: Boolean(
            p.dbs_verified_until && p.dbs_verified_until >= new Date().toISOString().slice(0, 10),
          ),
          location: Array.isArray(p.location) ? p.location[0] ?? undefined : p.location ?? undefined,
        }));
      }
    } catch {
      // section hides itself
    }
    return [];
  }

  async function fetchPromoCode(): Promise<HomepageData['promoCode']> {
    try {
      // Service role, not anon: #95 revoked anon SELECT on promo_codes so codes
      // can't be enumerated from the browser. This runs server-side only and
      // reads just the banner fields.
      const db = createServiceRole({ timeoutMs: HOMEPAGE_DB_TIMEOUT_MS });
      // PR11: admin-curated (show_on_home), active, inside its window; newest wins.
      const now = new Date().toISOString();
      const { data } = await (db as any)
        .from('promo_codes')
        .select('code, discount_type, discount_value')
        .eq('is_active', true)
        .eq('show_on_home', true)
        .or(`starts_at.is.null,starts_at.lte.${now}`)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data) {
        return {
          code: data.code,
          discountType: data.discount_type,
          discountValue: data.discount_value,
        };
      }
    } catch {
      // fallback
    }
    return null;
  }

  /* ── Public API ─────────────────────────────────────────── */

  // All six sections are public (anon-readable RLS) and none are user-specific,
  // so the whole bundle sits in the Next data cache for 5 minutes instead of
  // hitting the DB on every home visit.
  export const getHomepageData = unstable_cache(
    async (): Promise<HomepageData> => {
    const [categories, reviewSet, highlights, topPros, promoCode] = await Promise.all([
        fetchCategories(),
        fetchReviews(),
        fetchServiceHighlights(),
        fetchTopPros(),
        fetchPromoCode(),
      ]);

      return {
        categories,
        reviews: reviewSet.reviews,
        // The list is either all-DB or all-fallback (never mixed); only the
        // former is presented as genuine and goes into JSON-LD.
        reviewsAreReal: reviewSet.real,
        trending: highlights.trending,
        mostBooked: highlights.mostBooked,
        topPros,
        promoCode,
      };
    },
    ['homepage-data'],
    // Tagged so the admin app can flush it after a promo/catalogue write (PR3).
    { revalidate: 300, tags: ['homepage-data'] },
  );
