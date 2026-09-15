import Link from 'next/link';
import type { HomepageService } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';
import { ArrowRight } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';
import { customerAppUrl } from '@urban-assist/utils';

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

  // Absolute, not relative: Next resolves the relative paths we hand to
  // `alternates.canonical` against metadataBase, but it never touches a raw
  // JSON-LD blob, and a relative `url` is silently dropped from the graph.
  const base = customerAppUrl();

  // Deep-link to the SKU when the row carries its slugs; the category page is
  // the fallback for rows that only know their category (older fallbacks).
  const hrefFor = (s: HomepageService) =>
    s.subcategorySlug && s.slug
      ? `/services/${s.categorySlug}/${s.subcategorySlug}/${s.slug}`
      : `/services/${s.categorySlug}`;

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
            url: `${base}${hrefFor(s)}`,
          })),
        }
      : null;

  return (
    <section className="bg-white py-12 lg:py-16">
      {itemListJson && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJson) }}
        />
      )}
      <div className="mx-auto max-w-page px-6">
        <div className="mb-8 flex items-end justify-between gap-6">
          <div>
            <h3 className="text-title font-extrabold tracking-tight text-ink lg:text-display-sm">
              Trending Services
            </h3>
          </div>
          <a
            href="/services"
            className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-hairline bg-white py-1.5 pl-4 pr-1.5 text-body-sm font-bold text-ink shadow-card transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            View all
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </a>
        </div>
        {displayed.length === 0 ? (
          <p className="text-body-sm text-muted">No services available yet.</p>
        ) : (
          <ul tabIndex={0} aria-label="Trending services" className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2 scroll-px-6 scrollbar-none">
            {/* Horizontal snap rail, the same mechanics as the mobile ServiceRail
                and the chef showcase: bleeds to the container edge so the next
                card peeks and announces the scroll without a visible scrollbar.
                Reveal IS the <li>: a div between the <ul> and its items drops
                list semantics, so the rail stopped being announced as a list
                of N services. */}
            {displayed.map((s, i) => (
              <Reveal
                key={s.id}
                index={i}
                as="li"
                className="flex w-[min(72vw,280px)] shrink-0 snap-start"
              >
                  {/* Card anatomy per DESIGN §7 Cards — same as the mobile rail:
                      4:3 scene art, title, category line, mono price. */}
                  <Link
                    href={hrefFor(s)}
                    className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero"
                  >
                    <span className="relative block aspect-[4/3] overflow-hidden bg-surface-sunk">
                      <ServiceImage slug={s.categorySlug} caption="" variant="card" />
                    </span>
                    <span className="flex flex-1 flex-col px-4 pb-4 pt-3">
                      <span className="line-clamp-2 text-sm font-bold leading-5 text-ink">
                        {s.title}
                      </span>
                      <span className="mt-0.5 text-caption text-muted">{s.categoryName}</span>
                      <span className="mt-auto flex items-center justify-between pt-2">
                        <span className="font-mono-utility text-sm font-extrabold text-ink">
                          {pence(s.pricePence)}
                        </span>
                        <ArrowRight
                          className="h-4 w-4 -translate-x-1 text-accent-deep opacity-0 transition-all duration-fast group-hover:translate-x-0 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </span>
                    </span>
                  </Link>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
