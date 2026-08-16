import Link from 'next/link';
import { Footer } from '@/components/footer';
import { CatalogClient } from './catalog-client';
import { Suspense } from 'react';
import { getCatalogTree } from '@/lib/catalog';
import { getHomepageData } from '@/lib/homepage-data';
import { LocationBar } from '@/components/services/location-bar';
import { ServiceImage, PromoBanner, Skeleton } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import { ShieldCheck, BadgePoundSterling, CalendarCheck, Star } from 'lucide-react';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'All Services',
  description: 'Browse every home service category, room and job Urban Assist covers.',
  alternates: { canonical: '/services' },
};

const TRUST_CHIPS = [
  { icon: ShieldCheck, label: 'ID & DBS verified professionals' },
  { icon: BadgePoundSterling, label: 'Fixed upfront pricing' },
  { icon: CalendarCheck, label: 'Free cancellation' },
];

export default async function AllServicesPage() {
  const [categories, home] = await Promise.all([getCatalogTree(), getHomepageData()]);

  // Same dedupe as the home page: with a small marketplace the raw list
  // repeats the same category art back to back, which reads as a bug.
  // Most-booked is thin early on, so trending tops the row up to a full rail.
  const mostBooked = [...home.mostBooked, ...home.trending]
    .filter((item, i, arr) => arr.findIndex((o) => o.categorySlug === item.categorySlug) === i)
    .slice(0, 6);

  return (
    <>
      <main className="mx-auto max-w-page px-4 pb-28 pt-8 lg:px-6">
        {/* Page Header */}
        <div className="mb-10">
          <h1 className="text-[32px] font-bold text-ink lg:text-[40px] tracking-tight">
            All Services
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] text-muted leading-relaxed">
            Discover every home service category we cover. From cleaning to repairs, find trusted
            professionals in your area.
          </p>
          <div className="mt-4">
            <LocationBar />
          </div>
          <ul className="mt-4 flex flex-wrap gap-2">
            {TRUST_CHIPS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-1.5 rounded-full border border-hairline bg-white px-3 py-1.5 text-[12px] font-semibold text-ink shadow-sm"
              >
                <Icon className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Most booked — direct booking path before the full directory.
            Under 3 unique categories the rail reads as a broken carousel,
            so it stays hidden until the marketplace fills out. */}
        {mostBooked.length >= 3 && (
          <section aria-labelledby="most-booked-title" className="mb-10">
            <h2
              id="most-booked-title"
              className="mb-4 text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink"
            >
              Most booked services
            </h2>
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:px-0">
              {mostBooked.map((item) => (
                <Link
                  key={item.id}
                  href={`/services/${item.categorySlug}`}
                  className="tap w-[220px] shrink-0 snap-start transition active:scale-[0.98]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-hairline bg-bg">
                    <ServiceImage slug={item.categorySlug} caption="" variant="card" />
                  </div>
                  <p className="mt-2 line-clamp-2 text-[14px] font-bold leading-5 text-charcoal">
                    {item.title}
                  </p>
                  {item.rating ? (
                    <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-muted">
                      <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                      {item.rating.toFixed(2)}
                      {item.reviewCount ? <span>({item.reviewCount})</span> : null}
                    </p>
                  ) : (
                    <p className="mt-1 text-[12px] text-muted">{item.categoryName}</p>
                  )}
                  <p className="mt-1 font-mono-utility text-[14px] font-extrabold text-ink">
                    {pence(item.pricePence)}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Promo slot: single per page, real promo_codes only (DESIGN §7) */}
        {home.promoCode && (
          <section className="mb-10">
            <PromoBanner
              title={`${
                home.promoCode.discountType === 'percent'
                  ? `Save ${home.promoCode.discountValue}%`
                  : `Save ${pence(home.promoCode.discountValue)}`
              } on your first booking`}
              description="Valid for new customers only. Terms apply."
              code={home.promoCode.code}
              variant="brand"
              href="#catalog-directory"
              ctaLabel="Explore services"
            />
          </section>
        )}

        {/* Dense Catalog & Directory Client */}
        <div id="catalog-directory">
          <Suspense
            fallback={
              <div
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4"
                role="status"
                aria-busy="true"
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-hairline bg-white p-5 shadow-sm"
                  >
                    <Skeleton className="h-12 w-12 rounded-xl" />
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-3 w-14" />
                  </div>
                ))}
              </div>
            }
          >
            <CatalogClient categories={categories} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}
