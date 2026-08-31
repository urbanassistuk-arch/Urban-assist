import { getAllServices, getCatalogTree } from '@/lib/catalog';
import { BrowseClient } from '../../../components/services/browse-client';

export const metadata = {
  title: 'Browse Home Services',
  description:
    'Browse every home service Urban Assist covers -- cleaning, repairs, installation and more -- with upfront prices and verified professionals.',
  // ?q= and ?category= produce an unbounded set of near-duplicate URLs. One
  // canonical collapses them all onto the bare page.
  alternates: { canonical: '/browse' },
};

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ category?: string; q?: string }>;
}

/**
 * /browse lists SERVICES, not professionals.
 *
 * It used to query `provider_services` and render one card per provider
 * listing, which contradicted the booking model in four ways: customers book a
 * SKU (see book/[serviceId]/page.tsx), so the same service appeared once per
 * provider; the card advertised the provider's `price_pence` as a `/hr` rate
 * while checkout charges `service_skus.min_price_pence` as a flat fee; the
 * counter said "providers" under a heading that said "services"; and the
 * provider a customer picked here was discarded at checkout.
 *
 * Listing the catalogue instead removes that whole class. Providers remain
 * visible as trust content (/providers/:id, top-rated pros) without implying
 * that the customer chooses who fulfils the booking.
 *
 * No query of its own: the catalogue tree is already cached (5-min TTL) and
 * shared with every category page, so this costs nothing extra.
 */
export default async function BrowsePage(props: PageProps) {
  const searchParams = await props.searchParams;
  const [services, tree] = await Promise.all([getAllServices(), getCatalogTree()]);

  const category = searchParams.category
    ? tree.find((c) => c.slug === searchParams.category)
    : undefined;

  const q = searchParams.q?.trim().toLowerCase();
  const filtered = services.filter((s) => {
    if (category && s.categoryId !== category.id) return false;
    if (!q) return true;
    // Subcategory is searchable too: "oven" should find Oven Cleaning even
    // though the word lives on the group, not the SKU.
    return `${s.name} ${s.description} ${s.subcategoryName} ${s.categoryName}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <BrowseClient
      services={filtered}
      categoryName={category?.name ?? null}
      categories={tree.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))}
      query={searchParams.q ?? ''}
    />
  );
}
