import type { HomepageService } from '../lib/homepage-data';
import { serviceHref } from '../lib/service-href';
import { TrendingRail } from './trending-rail';
import { customerAppUrl, safeJsonLd } from '@urban-assist/utils';

interface FeaturedServicesProps {
  trending: HomepageService[];
}

/**
 * Server half of the trending section: dedupe, ordering and the ItemList
 * JSON-LD. The rail itself is a client component (it tracks scroll position
 * for its nav buttons) — keeping this wrapper on the server is what stops the
 * structured data from being shipped to the browser.
 */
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
            url: `${base}${serviceHref(s)}`,
          })),
        }
      : null;

  return (
    <section className="bg-white py-12 lg:py-16">
      {itemListJson && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListJson) }}
        />
      )}
      <div className="mx-auto max-w-page px-6">
        {displayed.length === 0 ? (
          <>
            <h3 className="mb-8 text-title font-extrabold tracking-tight text-ink lg:text-display-sm">
              Trending Services
            </h3>
            <p className="text-body-sm text-muted">
              No services available yet.{' '}
              {/* The rail carries the only "View all" link in this section, so
                  the empty state has to keep an escape hatch of its own. */}
              <a href="/services" className="font-bold text-accent-deep underline">
                Browse all services
              </a>
            </p>
          </>
        ) : (
          <TrendingRail services={displayed} />
        )}
      </div>
    </section>
  );
}
