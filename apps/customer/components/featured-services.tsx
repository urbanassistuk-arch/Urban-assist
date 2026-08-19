import Link from 'next/link';
import type { HomepageService } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';
import { ArrowRight } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';

interface FeaturedServicesProps {
  trending: HomepageService[];
}

export function FeaturedServices({ trending }: FeaturedServicesProps) {
  // One row per category — with a small marketplace the raw list repeats the
  // same category (and so the same art) back to back, which reads as a bug.
  const displayed = trending
    .filter((s, i) => trending.findIndex((o) => o.categorySlug === s.categorySlug) === i)
    .slice(0, 4);

  // ItemList of real bookable services — honest structured data (names and
  // prices come straight from the catalog), plus crawlable internal links.
  const itemListJson =
    displayed.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Trending services',
          itemListElement: displayed.map((s, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: s.title,
            url: `/services/${s.categorySlug}`,
          })),
        }
      : null;

  return (
    <section className="bg-white py-12">
      {itemListJson && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJson) }}
        />
      )}
      <div className="mx-auto max-w-page px-6">
        <div className="rounded-2xl border border-input-border bg-amber/[0.07] p-6 sm:p-8">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h3 className="text-[22px] font-extrabold tracking-tight text-ink">
                Trending Services
              </h3>
            </div>
            <a
              href="/services"
              className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-accent-deep transition hover:text-accent"
            >
              View all <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          {displayed.length === 0 ? (
            <p className="text-[13px] text-muted">No services available yet.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {displayed.map((s, i) => {
                return (
                  <Reveal key={s.id} index={i}>
                    <li>
                      <Link
                        href={`/services/${s.categorySlug}`}
                        className="group -mx-2 flex items-center gap-4 rounded-lg px-2 py-3.5 transition hover:bg-white/60"
                      >
                        {/* Photo thumbnail (21st product-list pattern) — the scene art
                            differs per category, so rows stop reading as duplicates.
                            ServiceImage falls back to icon-on-tile when art is missing. */}
                        <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-bg [&_img]:transition-transform [&_img]:duration-base [&_img]:ease-out-soft group-hover:[&_img]:scale-110">
                          <ServiceImage slug={s.categorySlug} caption="" variant="card" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-bold text-ink">
                            {s.title}
                          </span>
                          <p className="text-[11px] text-muted">{s.categoryName}</p>
                        </div>
                        <span className="font-mono-utility text-[14px] font-extrabold text-ink">
                          {pence(s.pricePence)}
                        </span>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 -translate-x-1 text-accent-deep opacity-0 transition-all duration-fast group-hover:translate-x-0 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  </Reveal>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
