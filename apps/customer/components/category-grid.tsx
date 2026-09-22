import { Grid3X3, ArrowRight } from 'lucide-react';
import { Badge, Reveal, ServiceImage, hasServiceCard, hasServiceIcon } from '@urban-assist/ui';
import type { HomepageCategory } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';

interface CategoryGridProps {
  categories: HomepageCategory[];
}

/*
  ONE tile, two sizes (migration #5 of docs/PLAN-service-card-unification.md;
  Floto usability audit 2026-09-21 findings #1 and #4).

  This grid used to branch into five markup blocks — feature / wide /
  all-services / photo-standard / text-only — with three title sizes, three
  price formats and an inner "Browse X" button on two of fifteen cards. Every
  card is now the same anatomy:

      image band (4:3, or 2:1 on the one lg anchor)
      title + optional icon
      price on one line, `From £x`, mono

  The only sanctioned differences between `lg` and `md` are the image ratio,
  the title size and whether a description renders. Anything else is a
  regression — see the plan's verification section.

  Editorial badges go through the Badge primitive — ink for the neutral
  "Browse" signal (an earlier fill-per-category palette made it read as a data
  attribute, which it is not), accent-solid reserved for the chef "Premium"
  chip. The className squares the pill off to the tile-badge shape.
*/
type TileBadge = { tone: 'ink' | 'accent-solid'; label: string } | undefined;
const TILE_BADGE_CLASS = 'rounded px-2 py-0.5 font-extrabold uppercase tracking-[0.04em]';

// The canonical Tile container from the card spec. Identical on both sizes.
const TILE_CLASS =
  'group flex h-full flex-col overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2';

interface Tile {
  id: string;
  size: 'lg' | 'md';
  href: string;
  slug: string;
  name: string;
  description?: string;
  caption: string;
  stripeType: 'A' | 'B';
  minPricePence?: number;
  /** Replaces the price line when the tile is not a bookable category. */
  priceNote?: string;
  badge?: TileBadge;
  spanClass: string;
}

function CategoryTile({ tile }: { tile: Tile }) {
  const isLarge = tile.size === 'lg';
  // `all-services` is not a service and has no photograph worth showing: its
  // old asset was an illustration collage with marketing copy baked into the
  // pixels, sitting next to twelve photographs. Same image band, honest
  // contents. The text-only fallback (no registered card art) uses it too, so
  // every cell in the grid has a band at the same ratio and every title sits
  // at the same y.
  const usePhoto = hasServiceCard(tile.slug) && tile.slug !== 'all-services';

  return (
    <a href={tile.href} className={TILE_CLASS}>
      {/* md pins the 4:3 band and lets the text block absorb the row's slack,
          so prices line up across a row. From sm up, lg is two rows tall, which
          left the text block with ~350px of void under a fixed band — so there
          the PICTURE absorbs the slack (`flex-1`) and the text block stays
          natural. The resulting slot is ~1.2:1, near enough to the 4:3 card
          asset's 8% safe margin, so both sizes use the same `card` art.
          Below sm the lg tile is only one row tall, so `flex-1` had nothing to
          fill and collapsed the picture to ~20px — it keeps a fixed 2:1 band
          there. */}
      <div
        className={`relative overflow-hidden bg-surface-sunk ${
          isLarge ? 'aspect-[2/1] sm:aspect-auto sm:min-h-0 sm:flex-1' : 'aspect-[4/3]'
        }`}
      >
        {usePhoto ? (
          <ServiceImage
            slug={tile.slug}
            caption={tile.caption}
            stripeType={tile.stripeType}
            variant="card"
          />
        ) : (
          <span className="grid h-full w-full place-items-center">
            {hasServiceIcon(tile.slug) ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`/images/services/${tile.slug}.webp`}
                alt=""
                loading="lazy"
                className="h-12 w-12 object-contain"
              />
            ) : (
              <Grid3X3 className="h-8 w-8 text-muted" aria-hidden="true" />
            )}
          </span>
        )}
        {tile.badge && (
          <Badge tone={tile.badge.tone} className={`absolute top-3 left-3 ${TILE_BADGE_CLASS}`}>
            {tile.badge.label}
          </Badge>
        )}
      </div>

      <div className={`flex flex-col p-4 ${isLarge ? '' : 'flex-1'}`}>
        <div className="flex items-start justify-between gap-2">
          <h3
            className={`font-extrabold leading-tight text-ink transition-colors group-hover:text-accent-deep ${
              isLarge ? 'text-body' : 'text-body-sm'
            }`}
          >
            {tile.name}
          </h3>
          {usePhoto && hasServiceIcon(tile.slug) && (
            <span className="h-7 w-7 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/images/services/${tile.slug}.webp`}
                alt=""
                loading="lazy"
                className="h-full w-full object-contain"
              />
            </span>
          )}
        </div>

        {/* Description on the anchor tile only. Every md tile carrying one and
            some not carrying one was half of what read as "noise". */}
        {isLarge && tile.description && (
          <p className="mt-2 text-meta leading-relaxed text-muted line-clamp-2">
            {tile.description}
          </p>
        )}

        {/* Bottom-anchored so every price in a row sits on one line — md tiles
            stretch to the tallest card in their row and titles wrap to one or
            two lines. The trending rail does the same. */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          {tile.priceNote ? (
            <span className="text-meta font-medium text-muted">{tile.priceNote}</span>
          ) : tile.minPricePence != null ? (
            <span className="font-mono-utility text-body-sm font-extrabold text-ink">
              From {pence(tile.minPricePence)}
            </span>
          ) : (
            <span />
          )}
          {/* The only affordance on the card. There used to be a bordered
              "Browse {name}" button on two of fifteen tiles, promising an
              interaction the other thirteen did not have — the whole tile is
              the link. */}
          <ArrowRight
            className="h-4 w-4 -translate-x-1 shrink-0 text-accent-deep opacity-0 transition-all duration-fast group-hover:translate-x-0 group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </div>
    </a>
  );
}

export function CategoryGrid({ categories }: CategoryGridProps) {
  const cleaning =
    categories.find((c) => c.slug.includes('cleaning') || c.id === 'cleaning') || categories[0];

  if (!cleaning) return null;

  const toTile = (c: HomepageCategory): Tile => ({
    id: c.id,
    size: 'md',
    href: `/services/${c.slug}`,
    slug: c.slug,
    name: c.name,
    description: c.description,
    caption: c.name,
    stripeType: 'A',
    minPricePence: c.minPricePence,
    spanClass: 'col-span-1 row-span-1',
  });

  const tiles: Tile[] = [
    {
      ...toTile(cleaning),
      size: 'lg',
      description: cleaning.description || 'Professional home and flat cleaning services.',
      caption: 'Cleaning service',
      stripeType: 'B',
      spanClass: 'col-span-2 row-span-1 sm:row-span-2',
    },
    // Catalog order (sortOrder), not a hand-written list. The old code named
    // six categories explicitly and appended everything else, so a new
    // category always landed at the tail and a renamed slug silently fell out
    // of its slot. Cleaning stays pinned because it is the anchor tile.
    ...categories.filter((c) => c.id !== cleaning.id).map(toTile),
  ];

  // Not sourced from the catalog: it is a navigation target, not a service, so
  // it has no SKUs and a catalog entry would leak "From £0" through the price
  // aggregations.
  tiles.splice(Math.min(6, tiles.length), 0, {
    id: 'all-services',
    size: 'md',
    href: '/services',
    slug: 'all-services',
    name: 'All services',
    caption: 'Browse catalog',
    stripeType: 'A',
    priceNote: 'Browse all categories',
    badge: { tone: 'ink', label: 'Browse' },
    spanClass: 'col-span-1 row-span-1',
  });

  return (
    <section className="bg-white py-12 lg:py-16">
      <div className="mx-auto max-w-page px-6">
        <div className="mb-10 flex items-end justify-between gap-6">
          <div>
            <h2 className="text-display-sm font-extrabold leading-tight tracking-tight text-ink lg:text-display">
              Explore our services
            </h2>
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

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {/* Chef on Demand is sold ONCE on this page, by <ChefBanner> directly
              above the grid (page.tsx). It used to be duplicated here as a
              pinned first tile — plus a trending-rail card — so the desktop
              home pitched the same service three times. */}
          {tiles.map((tile) => (
            <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
              <CategoryTile tile={tile} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
