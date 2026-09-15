import { Grid3X3, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import { Badge, Reveal, ServiceImage, hasServiceCard, hasServiceIcon } from '@urban-assist/ui';
import type { HomepageCategory } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';

interface CategoryGridProps {
  categories: HomepageCategory[];
}

/*
  Editorial badges go through the Badge primitive — ink for the neutral
  "Browse" signal (an earlier fill-per-category palette made it read as a data
  attribute, which it is not), accent-solid reserved for the chef "Premium"
  chip. The className squares the pill off to the tile-badge shape.
*/
type TileBadge = { tone: 'ink' | 'accent-solid'; label: string } | undefined;
const TILE_BADGE_CLASS = 'rounded px-2 py-0.5 font-extrabold uppercase tracking-[0.04em]';

export function CategoryGrid({ categories }: CategoryGridProps) {
  // Find specific categories to arrange them in a Bento Grid structure
  const cleaning = categories.find((c) => c.slug.includes('cleaning') || c.id === 'cleaning') || categories[0];
  const plumbing = categories.find((c) => c.slug.includes('plumbing') || c.id === 'plumbing') || categories[1];
  const electrical = categories.find((c) => c.slug.includes('electrical') || c.id === 'electrical') || categories[2];
  const heating = categories.find((c) => c.slug.includes('heating') || c.id === 'heating') || categories[3];
  const handyman = categories.find((c) => c.slug.includes('handyman') || c.id === 'handyman') || categories[4];
  const painting = categories.find((c) => c.slug.includes('painting') || c.id === 'painting') || categories[5];
  const gardening = categories.find((c) => c.slug.includes('gardening') || c.id === 'gardening') || categories[6];

  if (!cleaning || !plumbing) {
    return null;
  }

  const tiles = [
    {
      id: cleaning.id,
      type: 'feature' as const,
      category: cleaning,
      slug: cleaning.slug,
      name: cleaning.name,
      description: cleaning.description || 'Professional home and flat cleaning services.',
      icon: cleaning.icon,
      stripeType: 'B' as const,
      caption: 'Cleaning service',
      spanClass: 'col-span-2 row-span-1 sm:row-span-2',
      badge: undefined as TileBadge,
    },
    {
      id: plumbing.id,
      type: 'standard' as const,
      category: plumbing,
      slug: plumbing.slug,
      name: plumbing.name,
      description: plumbing.description,
      icon: plumbing.icon,
      stripeType: 'A' as const,
      caption: 'Plumbing service',
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
    },
    {
      id: electrical.id,
      type: 'standard' as const,
      category: electrical,
      slug: electrical.slug,
      name: electrical.name,
      description: electrical.description,
      icon: electrical.icon,
      stripeType: 'A' as const,
      caption: 'Electrical service',
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
    },
    {
      id: heating.id,
      type: 'standard' as const,
      category: heating,
      slug: heating.slug,
      name: heating.name,
      description: heating.description,
      icon: heating.icon,
      stripeType: 'A' as const,
      caption: 'Heating & boiler',
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
    },
    {
      id: handyman.id,
      type: 'standard' as const,
      category: handyman,
      slug: handyman.slug,
      name: handyman.name,
      description: handyman.description,
      icon: handyman.icon,
      stripeType: 'A' as const,
      caption: 'Handyman service',
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
    },
    {
      id: painting.id,
      type: 'standard' as const,
      category: painting,
      slug: painting.slug,
      name: painting.name,
      description: painting.description,
      icon: painting.icon,
      stripeType: 'A' as const,
      caption: 'Painting & decor',
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
    },
    {
      id: 'all-services',
      type: 'all-services' as const,
      slug: 'all-services',
      name: 'All services',
      description: 'Browse our complete catalog of professional services.',
      icon: 'grid',
      stripeType: 'A' as const,
      caption: 'Browse catalog',
      spanClass: 'col-span-1 row-span-1',
      badge: { tone: 'ink', label: 'Browse' } as TileBadge,
    },
    {
      id: gardening.id,
      type: 'wide' as const,
      category: gardening,
      slug: gardening.slug,
      name: gardening.name,
      description: gardening.description || 'Professional gardening and outdoor maintenance.',
      icon: gardening.icon,
      stripeType: 'B' as const,
      caption: 'Gardening & outdoor',
      spanClass: 'col-span-2 row-span-1',
      badge: undefined as TileBadge,
    },
  ];

  const usedIds = new Set([cleaning.id, plumbing.id, electrical.id, heating.id, handyman.id, painting.id, gardening.id]);
  const extraCategories = categories.filter(c => !usedIds.has(c.id)).map(c => ({
      id: c.id,
      type: 'standard' as const,
      category: c,
      slug: c.slug,
      name: c.name,
      description: c.description || '',
      icon: c.icon,
      stripeType: 'A' as const,
      caption: c.name,
      spanClass: 'col-span-1 row-span-1',
      badge: undefined as TileBadge,
  }));

  tiles.push(...extraCategories);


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
              home pitched the same service three times. It is not sourced
              from the catalog either: it has no SKUs, so a catalog entry would
              leak "From £0" through the price aggregations.
              (Honest-V1: no "Most booked" claim until the data backs it.) */}
          {tiles.map((tile) => {

            if (tile.type === 'feature') {
              return (
                <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
                <a
                  key={tile.id}
                  href={`/services/${tile.slug}`}
                  className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  {/* banner, not card: this slot is 2:1 and card art is 4:3
                      with only an 8% safe margin (public/images/services/
                      README.md), so cover-cropping it here ate a third of the
                      frame. Banner art is 2.33:1 — a 7%-per-edge crop. Slugs
                      with no banner file fall through to the card asset. */}
                  <div className="relative aspect-[2/1] overflow-hidden">
                    <ServiceImage slug={tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="banner" />
                    {tile.badge && (
                      <Badge tone={tile.badge.tone} className={`absolute top-4 left-4 ${TILE_BADGE_CLASS}`}>
                        {tile.badge.label}
                      </Badge>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-title-xs font-extrabold leading-tight text-ink group-hover:text-accent transition-colors">
                          {tile.name}
                        </h3>
                        <span className="flex-shrink-0 h-9 w-9">
                          <Image src={`/images/services/${tile.slug}.webp`} alt="" width={36} height={36} className="h-full w-full object-contain" />
                        </span>
                      </div>
                      <p className="mt-2 text-meta leading-relaxed text-muted line-clamp-2 sm:line-clamp-none">
                        {tile.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
                      {tile.category && (
                        <div>
                          <span className="text-caption uppercase tracking-wider text-muted block">From</span>
                          <span className="font-mono-utility text-base font-extrabold text-ink">
                            {pence(tile.category.minPricePence)}
                          </span>
                        </div>
                      )}
                      <span className="rounded-lg border border-accent text-accent-deep px-4 py-1.5 text-xs font-bold transition group-hover:bg-accent group-hover:text-on-accent">
                        Browse {tile.name}
                      </span>
                    </div>
                  </div>
                </a>
                </Reveal>
              );
            }

            if (tile.type === 'wide') {
              return (
                <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
                <a
                  key={tile.id}
                  href={`/services/${tile.slug}`}
                  className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:flex-row"
                >
                  <div className="p-4 flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      {/* No "Popular Choice" here: an editorial claim with no
                          data behind it (Honest-V1). Badges are data-driven
                          or absent. */}
                      {tile.badge && (
                        <div className="mb-1.5">
                          <Badge tone={tile.badge.tone} className={`px-1.5 ${TILE_BADGE_CLASS}`}>
                            {tile.badge.label}
                          </Badge>
                        </div>
                      )}
                      <h3 className="text-base font-bold leading-tight text-ink group-hover:text-accent transition-colors flex items-center justify-between gap-2">
                        {tile.name}
                        <span className="sm:hidden flex-shrink-0 h-7 w-7">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                        </span>
                      </h3>
                      <p className="mt-1 text-meta leading-relaxed text-muted line-clamp-2">
                        {tile.description}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      {tile.category && (
                        <span className="font-mono-utility text-sm font-extrabold text-ink">
                          From {pence(tile.category.minPricePence)}
                        </span>
                      )}
                      <span className="text-xs font-bold text-accent-deep group-hover:text-accent-deep-hover flex items-center gap-1">
                        Browse {tile.name} <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                  {/* Card art is 4:3 with an 8% safe margin, so the slot has to
                      stay near that ratio. Mobile was 3:1 (55% of the frame
                      cropped away); 3:2 costs 5.5% per edge. Desktop stretched
                      to the bento row height, which made the slot PORTRAIT and
                      cut ~35% off the sides — so the column still stretches
                      (it carries the divider) but the picture is a fixed 4:3
                      box centred in it. */}
                  <div className="relative aspect-[3/2] shrink-0 overflow-hidden border-t border-hairline sm:flex sm:aspect-auto sm:h-auto sm:w-1/2 sm:items-center sm:border-l sm:border-t-0">
                    <div className="relative h-full w-full sm:h-auto sm:aspect-[4/3]">
                      <ServiceImage slug={tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                    </div>
                    <span className="hidden sm:block absolute bottom-4 right-4 h-9 w-9 rounded-full bg-white shadow-sm border border-input-border group-hover:border-accent transition p-0.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                    </span>
                  </div>
                </a>
                </Reveal>
              );
            }

            if (tile.type === 'all-services') {
              return (
                <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
                <a
                  key={tile.id}
                  href="/services"
                  className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <ServiceImage slug={tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                    {tile.badge && (
                      <Badge tone={tile.badge.tone} className={`absolute top-3 left-3 ${TILE_BADGE_CLASS}`}>
                        {tile.badge.label}
                      </Badge>
                    )}
                  </div>
                  <div className="p-3 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold leading-tight text-ink group-hover:text-accent transition-colors">
                        {tile.name}
                      </h3>
                      <span className="flex-shrink-0 grid h-7 w-7 place-items-center rounded-lg bg-ink/5 group-hover:bg-accent/10 transition-colors">
                        <Grid3X3 className="h-4 w-4 text-ink group-hover:text-accent transition-colors" />
                      </span>
                    </div>
                    <p className="mt-1 text-caption font-medium text-muted">
                      Browse all categories
                    </p>
                  </div>
                </a>
                </Reveal>
              );
            }

            // Standard tile without registered card art: a compact text-only
            // tile (same border/radius/padding, no image slot). ServiceImage
            // would otherwise fall to icon-on-tile or stripes, and a row of
            // those read as blank white boxes next to the photographed tiles.
            if (!hasServiceCard(tile.slug)) {
              return (
                <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
                <a
                  key={tile.id}
                  href={`/services/${tile.slug}`}
                  className="group flex h-full flex-col justify-between rounded-2xl border border-hairline bg-white p-4 shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold leading-tight text-ink group-hover:text-accent transition-colors">
                        {tile.name}
                      </h3>
                      {hasServiceIcon(tile.slug) && (
                        <span className="flex-shrink-0 h-7 w-7">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                        </span>
                      )}
                    </div>
                    {tile.description && (
                      <p className="mt-1.5 text-meta leading-relaxed text-muted line-clamp-2">
                        {tile.description}
                      </p>
                    )}
                  </div>
                  {tile.category && (
                    <p className="mt-3 font-mono-utility text-caption font-extrabold text-ink">
                      From {pence(tile.category.minPricePence)}
                    </p>
                  )}
                </a>
                </Reveal>
              );
            }

            return (
              <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
              <a
                key={tile.id}
                href={`/services/${tile.slug}`}
                className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <ServiceImage slug={tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                  {tile.badge && (
                    <Badge tone={tile.badge.tone} className={`absolute top-3 left-3 ${TILE_BADGE_CLASS}`}>
                      {tile.badge.label}
                    </Badge>
                  )}
                </div>
                <div className="p-3 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold leading-tight text-ink group-hover:text-accent transition-colors">
                      {tile.name}
                    </h3>
                    <span className="flex-shrink-0 h-7 w-7">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                    </span>
                  </div>
                  {tile.category && (
                    <p className="mt-1 font-mono-utility text-caption font-extrabold text-ink">
                      From {pence(tile.category.minPricePence)}
                    </p>
                  )}
                </div>
              </a>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
