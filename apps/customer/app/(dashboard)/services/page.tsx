import { Suspense } from 'react';
import { Footer } from '@/components/footer';
import { CatalogClient } from './catalog-client';
import { getCatalogTree } from '@/lib/catalog';
import { getHomepageData } from '@/lib/homepage-data';
import { Skeleton } from '@urban-assist/ui';
import type { HomepageService } from '@/lib/homepage-data';
import type { Category } from '@/lib/services-data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Home Services',
  description: 'Find, compare and book trusted home services with clear upfront pricing.',
  alternates: { canonical: '/services' },
};

function selectFeaturedServices(
  mostBooked: HomepageService[],
  trending: HomepageService[],
  catalog: Category[],
): HomepageService[] {
  const candidates = [...mostBooked, ...trending];
  const selected: HomepageService[] = [];
  const titles = new Set<string>();
  const categories = new Set<string>();

  const add = (item: HomepageService) => {
    const title = item.title.trim().toLowerCase();
    if (!title || titles.has(title)) return;
    titles.add(title);
    categories.add(item.categorySlug);
    selected.push(item);
  };

  for (const item of candidates) {
    if (selected.length === 4) break;
    if (!categories.has(item.categorySlug)) add(item);
  }

  for (const item of candidates) {
    if (selected.length === 4) break;
    add(item);
  }

  for (const category of catalog) {
    if (selected.length === 4) break;
    if (categories.has(category.slug)) continue;
    const services = category.subcategories.flatMap((subcategory) => subcategory.services);
    const service = services.find((item) => item.isPopular) ?? services[0];
    if (!service) continue;
    add({
      id: `catalog-${service.id}`,
      title: service.name,
      categorySlug: category.slug,
      categoryName: category.name,
      icon: category.icon,
      pricePence: service.minPricePence,
    });
  }

  return selected;
}

export default async function AllServicesPage() {
  const [categories, home] = await Promise.all([getCatalogTree(), getHomepageData()]);

  const featuredServices = selectFeaturedServices(home.mostBooked, home.trending, categories);

  return (
    <>
      {/* A div, not <main>: AppShell already renders the page's one
          <main id="main-content"> and this sits inside it. */}
      <div className="mx-auto max-w-page px-4 pb-20 pt-5 sm:pt-8 lg:px-6 lg:pb-24">
        <Suspense
          fallback={
            <div className="space-y-8" role="status" aria-busy="true">
              <Skeleton className="h-[360px] rounded-3xl" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => (
                  <Skeleton key={index} className="aspect-[4/3] rounded-2xl" />
                ))}
              </div>
            </div>
          }
        >
          <CatalogClient
            categories={categories}
            mostBooked={featuredServices}
            trending={home.trending}
          />
        </Suspense>
      </div>
      <Footer />
    </>
  );
}
