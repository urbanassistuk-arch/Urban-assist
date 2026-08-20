import Link from 'next/link';
import type { HomepageService } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';
import { ArrowRight } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';

interface FeaturedServicesProps {
  trending: HomepageService[];
}

export function FeaturedServices({ trending }: FeaturedServicesProps) {
  // Up to 8 cards, category variety first, then distinct-titled extras.
  // Never repeat a title — two identical cards read as a rendering bug, and
  // an honest 2-card row beats a padded grid of duplicates.
  const seen = new Set<string>();
  const unique = trending.filter((s) => {
    const key = `${s.categorySlug}:${s.title.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const byCategory = unique.filter(
    (s, i) => unique.findIndex((o) => o.categorySlug === s.categorySlug) === i,
  );
  const displayed = [...byCategory, ...unique.filter((s) => !byCategory.includes(s))].slice(0, 8);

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
        <div className="mb-6 flex items-end justify-between gap-4">
          <h3 className="text-[22px] font-extrabold tracking-tight text-ink">
            Trending Services
          </h3>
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
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {displayed.map((s, i) => (
              <Reveal key={s.id} index={i}>
                <li className="h-full">
                  {/* Card anatomy per DESIGN §7 Cards — same as the mobile rail:
                      4:3 scene art, title, category line, mono price. */}
                  <Link
                    href={`/services/${s.categorySlug}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-hairline bg-white transition hover:shadow-card active:scale-[0.99]"
                  >
                    <span className="relative block aspect-[4/3] overflow-hidden bg-bg [&_img]:transition-transform [&_img]:duration-base [&_img]:ease-out-soft group-hover:[&_img]:scale-105">
                      <ServiceImage slug={s.categorySlug} caption="" variant="card" />
                    </span>
                    <span className="flex flex-1 flex-col px-4 pb-4 pt-3">
                      <span className="line-clamp-2 text-[14px] font-bold leading-5 text-ink">
                        {s.title}
                      </span>
                      <span className="mt-0.5 text-[11px] text-muted">{s.categoryName}</span>
                      <span className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-mono-utility text-[14px] font-extrabold text-ink">
                          {pence(s.pricePence)}
                        </span>
                        <ArrowRight
                          className="h-4 w-4 -translate-x-1 text-accent-deep opacity-0 transition-all duration-fast group-hover:translate-x-0 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </span>
                    </span>
                  </Link>
                </li>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
