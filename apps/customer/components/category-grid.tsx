import { Grid3X3, ArrowRight } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';
import type { HomepageCategory } from '../lib/homepage-data';
import { pence } from '@urban-assist/lib';

interface CategoryGridProps {
  categories: HomepageCategory[];
}

/*
  All badges share one neutral ink pill. The earlier fill-per-category palette
  (Sage/Amber/Ember/Marine) made "trending" read as a data attribute, which it
  is not — the labels are editorial signals, so the fill must not look like a
  metric. Ink/white clears AA on every art crop at 11px.
*/
const INK = '#092634';
const WHITE = '#FFFFFF';
const BADGE_STYLE = { bg: INK, fg: WHITE };
const badgeColors: Record<string, { bg: string; fg: string; label: string }> = {
  sparkles: { ...BADGE_STYLE, label: 'Top rated' },
  wrench: { ...BADGE_STYLE, label: 'Popular' },
  zap: { ...BADGE_STYLE, label: 'Popular' },
  settings: { ...BADGE_STYLE, label: 'Trending' },
  leaf: { ...BADGE_STYLE, label: 'Trending' },
  hammer: { ...BADGE_STYLE, label: 'Popular' },
  paintbrush: { ...BADGE_STYLE, label: 'Popular' },
  lock: { ...BADGE_STYLE, label: 'New' },
};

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

  // Art dropped into public/images/services/ whose file name differs from the slug
  const art: Record<string, string> = {
    [cleaning.slug]: 'home-cleaning-big',
    [plumbing.slug]: 'plumbing-solution',
    [electrical.slug]: 'electrical-repair',
  };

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
      badge: badgeColors[cleaning.icon] ?? { ...BADGE_STYLE, label: 'Top rated' },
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
      badge: badgeColors[plumbing.icon],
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
      badge: badgeColors[electrical.icon],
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
      badge: badgeColors[heating.icon],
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
      badge: badgeColors[handyman.icon],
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
      badge: badgeColors[painting.icon],
    },
    {
      id: 'all-services',
      type: 'all-services' as const,
      slug: 'all-services',
      name: 'All Services',
      description: 'Browse our complete catalog of professional services.',
      icon: 'grid',
      stripeType: 'A' as const,
      caption: 'Browse catalog',
      spanClass: 'col-span-1 row-span-1',
      badge: { ...BADGE_STYLE, label: 'Browse' },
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
      badge: badgeColors[gardening.icon],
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
      badge: badgeColors[c.icon],
  }));

  tiles.push(...extraCategories);


  return (
    <section className="bg-white py-16 lg:py-24">
      <div className="mx-auto max-w-page px-6">
        <div className="mb-10 flex items-end justify-between gap-6">
          <div>
            <p className="font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-deep">
              Browse the catalog
            </p>
            <h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight text-ink lg:text-[36px]">
              Explore our services
            </h2>
          </div>
          <a
            href="/services"
            className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-hairline bg-white py-1.5 pl-4 pr-1.5 text-[13px] font-bold text-ink shadow-card transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            View all
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-on-accent transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </a>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {tiles.map((tile) => {

            if (tile.type === 'feature') {
              return (
                <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
                <a
                  key={tile.id}
                  href={`/services/${tile.slug}`}
                  className="group card-shadow card overflow-hidden rounded-xl border-hairline transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero hover:-translate-y-1 flex flex-col h-full justify-between active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <div className="relative aspect-[2/1] overflow-hidden">
                    <ServiceImage slug={art[tile.slug] ?? tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                    {tile.badge && (
                      <span
                        className="absolute top-4 left-4 rounded px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.04em]"
                        style={{ background: tile.badge.bg, color: tile.badge.fg }}
                      >
                        {tile.badge.label}
                      </span>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-[18px] font-extrabold leading-tight text-ink group-hover:text-accent transition-colors">
                          {tile.name}
                        </h3>
                        <span className="flex-shrink-0 h-9 w-9">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                        </span>
                      </div>
                      <p className="mt-2 text-[12px] leading-relaxed text-muted line-clamp-2 sm:line-clamp-none">
                        {tile.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
                      {tile.category && (
                        <div>
                          <span className="text-[11px] uppercase tracking-wider text-muted block">From</span>
                          <span className="text-[16px] font-extrabold text-ink">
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
                  className="group card-shadow card overflow-hidden rounded-xl border-hairline transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero hover:-translate-y-1 flex flex-col sm:flex-row h-full active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <div className="p-4 flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        {tile.badge && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em]"
                            style={{ background: tile.badge.bg, color: tile.badge.fg }}
                          >
                            {tile.badge.label}
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-success-deep">Popular Choice</span>
                      </div>
                      <h3 className="text-[16px] font-bold leading-tight text-ink group-hover:text-accent transition-colors flex items-center justify-between gap-2">
                        {tile.name}
                        <span className="sm:hidden flex-shrink-0 h-7 w-7">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                        </span>
                      </h3>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted line-clamp-2">
                        {tile.description}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      {tile.category && (
                        <span className="text-[14px] font-extrabold text-ink">
                          From {pence(tile.category.minPricePence)}
                        </span>
                      )}
                      <span className="text-xs font-bold text-accent-deep group-hover:text-accent-deep-hover flex items-center gap-1">
                        Browse {tile.name} <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>
                  <div className="relative aspect-[3/1] sm:aspect-auto sm:h-auto sm:w-2/5 overflow-hidden border-t sm:border-t-0 sm:border-l border-hairline shrink-0">
                    <ServiceImage slug={art[tile.slug] ?? tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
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
                  className="group card-shadow card overflow-hidden rounded-xl border-hairline transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero hover:-translate-y-1 flex flex-col justify-between h-full active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <ServiceImage slug={art[tile.slug] ?? tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                    <span
                      className="absolute top-3 left-3 rounded px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em]"
                      style={{ background: tile.badge.bg, color: tile.badge.fg }}
                    >
                      {tile.badge.label}
                    </span>
                  </div>
                  <div className="p-3 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-bold leading-tight text-ink group-hover:text-accent transition-colors">
                        {tile.name}
                      </h3>
                      <span className="flex-shrink-0 grid h-7 w-7 place-items-center rounded-lg bg-ink/5 group-hover:bg-accent/10 transition-colors">
                        <Grid3X3 className="h-4 w-4 text-ink group-hover:text-accent transition-colors" />
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-muted">
                      Browse all categories
                    </p>
                  </div>
                </a>
                </Reveal>
              );
            }

            return (
              <Reveal key={tile.id} className={`h-full ${tile.spanClass}`}>
              <a
                key={tile.id}
                href={`/services/${tile.slug}`}
                className="group card-shadow card overflow-hidden rounded-xl border-hairline transition-all duration-base ease-out-soft hover:border-accent hover:shadow-hero hover:-translate-y-1 flex flex-col justify-between h-full active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <ServiceImage slug={art[tile.slug] ?? tile.slug} caption={tile.caption} stripeType={tile.stripeType} variant="card" />
                  {tile.badge && (
                    <span
                      className="absolute top-3 left-3 rounded px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em]"
                      style={{ background: tile.badge.bg, color: tile.badge.fg }}
                    >
                      {tile.badge.label}
                    </span>
                  )}
                </div>
                <div className="p-3 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-bold leading-tight text-ink group-hover:text-accent transition-colors">
                      {tile.name}
                    </h3>
                    <span className="flex-shrink-0 h-7 w-7">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/images/services/${tile.slug}.webp`} alt="" loading="lazy" className="h-full w-full object-contain" />
                    </span>
                  </div>
                  {tile.category && (
                    <p className="mt-1 text-[11px] font-medium text-success-deep">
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
