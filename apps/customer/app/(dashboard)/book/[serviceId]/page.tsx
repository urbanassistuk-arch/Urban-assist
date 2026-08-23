import { notFound, redirect } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { resolveServicePrice } from '@urban-assist/domain/pricing';
import { BookFlow } from './book-flow';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function BookPage(props: {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ pro?: string }>;
}) {
  const params = await props.params;
  const search = await props.searchParams;
  const db = await getSupabaseServer();
  const { data: legacyService } = await db
    .from('provider_services')
    .select(
      'id, title, sku_id, price_pence, duration_mins, category_id, sku:service_skus(min_price_pence), provider:profiles!inner(id, full_name, avatar_url, rating_avg, kyc_status), category:service_categories!inner(name, slug)',
    )
    .eq('id', params.serviceId)
    .single();

  // Customers book the SERVICE, never a provider. Any legacy provider_services
  // link (old rebook rails, bookmarks, saved carts) lands on its SKU instead —
  // one redirect here retires the whole provider-direct class without touching
  // the surfaces that still emit those ids. Skuless rows (pre-SKU legacy data)
  // keep the old flow.
  if (legacyService?.sku_id && legacyService.sku_id !== params.serviceId) {
    redirect(`/book/${legacyService.sku_id}`);
  }

  let service: any = legacyService;
  const bookingMode: 'provider_service' | 'service_sku' = legacyService ? 'provider_service' : 'service_sku';
  if (!service && UUID_RE.test(params.serviceId)) {
    const { data: sku } = await db
      .from('service_skus')
      .select('id, name, description, min_price_pence, duration_mins, subcategory:service_subcategories!inner(category:service_categories!inner(name, slug))')
      .eq('id', params.serviceId)
      .eq('is_active', true)
      .single();
    const subcategory = Array.isArray((sku as any)?.subcategory) ? (sku as any).subcategory[0] : (sku as any)?.subcategory;
    const category = Array.isArray(subcategory?.category) ? subcategory.category[0] : subcategory?.category;
    if (sku && category) {
      service = {
        id: sku.id,
        title: sku.name,
        description: sku.description,
        sku_id: sku.id,
        price_pence: sku.min_price_pence,
        duration_mins: sku.duration_mins ?? 60,
        category_id: null,
        provider: null,
        category,
      };
    }
  }
  if (!service) return notFound();

  const {
    data: { user },
  } = await db.auth.getUser();
  const [{ data: addresses }, walletRes, previousRes] = await Promise.all([
    user
      ? db
          .from('addresses')
          .select('*')
          .eq('profile_id', user.id)
          .order('is_default', { ascending: false })
      : Promise.resolve({ data: [] as unknown[] }),
    user ? db.rpc('wallet_balance', { p_profile_id: user.id }) : Promise.resolve({ data: 0 }),
    user
      ? db
          .from('bookings')
          .select('provider_id, provider:profiles!bookings_provider_id_fkey(id, full_name)')
          .eq('customer_id', user.id)
          .eq('category_id', service.category_id)
          .eq('status', 'completed')
          .not('provider_id', 'is', null)
          .order('completed_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const previousRaw = previousRes.data as
    | {
        provider_id: string;
        provider: { id: string; full_name: string | null } | { id: string; full_name: string | null }[] | null;
      }
    | null;
  const previousProviderRow = Array.isArray(previousRaw?.provider)
    ? previousRaw?.provider[0]
    : previousRaw?.provider;
  const listedProvider = Array.isArray(service.provider) ? service.provider[0] : service.provider;
  const previousProvider =
    previousProviderRow && listedProvider && previousRaw?.provider_id !== listedProvider.id
      ? { id: previousProviderRow.id, full_name: previousProviderRow.full_name ?? 'your previous professional' }
      : null;

  // A pro reached from /providers/:id (or any "book this pro" surface) arrives
  // as ?pro=. Customers still book the SERVICE — this is carried through only as
  // preferred_provider_id, which rankCandidates treats as a soft signal that
  // reorders already-eligible candidates and skips ineligible ones. Before this,
  // tapping a pro and then "Book service" discarded the choice silently.
  // Approved providers only: preferring an unvetted pro would be a promise the
  // matching engine is right to ignore.
  const requestedProviderRow =
    search.pro && UUID_RE.test(search.pro)
      ? (
          await db
            .from('profiles')
            .select('id, full_name')
            .eq('id', search.pro)
            .eq('role', 'provider')
            .eq('kyc_status', 'approved')
            .maybeSingle()
        ).data
      : null;
  const requestedProvider = requestedProviderRow
    ? {
        id: requestedProviderRow.id,
        full_name: requestedProviderRow.full_name ?? 'this professional',
      }
    : null;

  const bookService = {
    ...service,
    bookingMode,
    price_pence: resolveServicePrice(service, Array.isArray(service.sku) ? service.sku[0] : service.sku),
    provider: listedProvider ?? null,
    category: Array.isArray(service.category) ? service.category[0] : service.category,
  };

  return (
    <BookFlow
      service={bookService as any}
      addresses={addresses ?? []}
      walletBalance={typeof walletRes.data === 'number' ? walletRes.data : 0}
      previousProvider={previousProvider}
      requestedProvider={requestedProvider}
      cardEnabled={Boolean(process.env.STRIPE_SECRET_KEY?.trim())}
    />
  );
}
