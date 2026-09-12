'use client';
import * as React from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Flame, X } from 'lucide-react';
import { Button, EmptyState, BottomSheet } from '@urban-assist/ui';
import type { FlatService } from '../../lib/catalog';
import { ServiceCard } from './service-card';

// Divisible by 2, 3 and 4 so the last row before the button is never ragged at
// any grid breakpoint.
const PAGE_SIZE = 24;

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

interface BrowseClientProps {
  services: FlatService[];
  categoryName: string | null;
  categories: CategoryItem[];
  query: string;
}

/**
 * Service discovery.
 *
 * Rating and distance filters are deliberately absent: both are attributes of a
 * professional, and the customer does not choose one here — they choose a
 * service and matching assigns the pro. Filtering by a stranger's star average
 * would be a lever that moves nothing.
 */
export function BrowseClient({ services, categoryName, categories, query }: BrowseClientProps) {
  const [selectedCats, setSelectedCats] = React.useState<string[]>([]);
  const [popularOnly, setPopularOnly] = React.useState(false);
  const [showFilters, setShowFilters] = React.useState(false);

  // Derived from the data, never a literal. A hardcoded 100 used to sit on both
  // the default and the slider max, so anything dearer was unreachable at every
  // filter position.
  const priceCeiling = React.useMemo(() => {
    const highest = services.reduce((max, s) => Math.max(max, s.minPricePence / 100), 0);
    return Math.max(50, Math.ceil(highest / 10) * 10);
  }, [services]);
  const [maxPrice, setMaxPrice] = React.useState<number>(priceCeiling);

  const filtered = React.useMemo(
    () =>
      services.filter((s) => {
        if (selectedCats.length > 0 && !selectedCats.includes(s.categoryId)) return false;
        if (s.minPricePence / 100 > maxPrice) return false;
        if (popularOnly && !s.isPopular) return false;
        return true;
      }),
    [services, selectedCats, maxPrice, popularOnly],
  );

  // ponytail: slice, not virtualisation. 147 cards in a responsive grid would
  // need column-count and row-height measurement, would break Ctrl+F, and
  // remounting rows partly undoes the lazy-loading of the card art. Reach for a
  // windowing lib only if the catalogue passes a few thousand SKUs.
  const [visible, setVisible] = React.useState(PAGE_SIZE);

  // Any filter change collapses back to one page — otherwise a customer who
  // paged to 96 and then cleared the filters lands on the full DOM again.
  React.useEffect(() => setVisible(PAGE_SIZE), [selectedCats, maxPrice, popularOnly]);

  const toggleCategory = (id: string) =>
    setSelectedCats((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const resetFilters = () => {
    setSelectedCats([]);
    setMaxPrice(priceCeiling);
    setPopularOnly(false);
  };

  const priceFilter = (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor="max-price" className="text-xs font-bold uppercase tracking-wider text-muted">
          Max price
        </label>
        <span className="font-mono-utility text-sm font-extrabold tabular-nums text-ink">
          £{maxPrice}
        </span>
      </div>
      {/* Height, track and thumb come from the base input[type=range] rule in
          globals.css — a 48px touch target with a 4px visible track. It used
          to be `h-1`, i.e. a 198×4px target. */}
      <input
        id="max-price"
        type="range"
        min={10}
        max={priceCeiling}
        step={5}
        value={maxPrice}
        onChange={(e) => setMaxPrice(Number(e.target.value))}
        className="w-full"
      />
      <div className="flex justify-between font-mono-utility text-caption tabular-nums text-muted">
        <span>£10</span>
        <span>£{priceCeiling}</span>
      </div>
    </div>
  );

  const categoryFilter = (
    <fieldset className="space-y-2">
      <legend className="text-xs font-bold uppercase tracking-wider text-muted">Categories</legend>
      <div className="space-y-1.5">
        {categories.map((cat) => (
          <label
            key={cat.id}
            className="tap flex cursor-pointer items-center gap-2 text-sm text-ink"
          >
            <input
              type="checkbox"
              checked={selectedCats.includes(cat.id)}
              onChange={() => toggleCategory(cat.id)}
              className="h-5 w-5 rounded border-input-border accent-[rgb(var(--accent))]"
            />
            <span>{cat.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-4 sm:px-6 lg:px-10 lg:py-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
            Browse
          </p>
          <h1 className="mt-2 text-title font-extrabold tracking-tight text-ink">
            {categoryName ?? 'All services'}
          </h1>
          <p aria-live="polite" className="mt-1 text-sm text-muted">
            {filtered.length} {filtered.length === 1 ? 'service' : 'services'}
            {query ? ` matching "${query}"` : ''}
          </p>
          {/* The ?category= filter is applied server-side, so none of the
              client filters could clear it — the only way out was the URL bar.
              A removable chip links back to the unfiltered list. */}
          {categoryName && (
            <Link
              href="/browse"
              aria-label={`Clear category filter: ${categoryName}`}
              className="tap mt-2 inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent/10 px-3.5 py-1 text-xs font-bold text-accent-deep-hover transition hover:bg-accent/15"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {categoryName}
            </Link>
          )}
        </div>
        <Link
          href="/services"
          className="inline-flex min-h-11 shrink-0 items-center px-1 text-xs font-semibold text-muted hover:text-ink"
        >
          All categories
        </Link>
      </header>

      {/* Mobile filter chips */}
      <div tabIndex={0} aria-label="Filters" className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none lg:hidden">
        <button
          type="button"
          onClick={() => setShowFilters(true)}
          aria-haspopup="dialog"
          className="tap flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-white px-3.5 py-1 text-xs font-medium text-ink transition hover:border-ink"
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" /> Filters
        </button>
        <button
          type="button"
          onClick={() => setPopularOnly((v) => !v)}
          aria-pressed={popularOnly}
          className={`tap shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition ${
            popularOnly
              ? 'border-accent bg-accent/10 text-accent-deep-hover'
              : 'border-hairline bg-white text-muted'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Flame className="h-3 w-3" aria-hidden="true" /> Popular
          </span>
        </button>
        {categories.slice(0, 6).map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => toggleCategory(cat.id)}
            aria-pressed={selectedCats.includes(cat.id)}
            className={`tap shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-bold transition ${
              selectedCats.includes(cat.id)
                ? 'border-accent bg-accent/10 text-accent-deep-hover'
                : 'border-hairline bg-white text-muted'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        <aside className="hidden h-fit space-y-6 rounded-xl border border-hairline bg-white p-5 shadow-card lg:block">
          <h2 className="mb-4 border-b border-hairline pb-2 font-display font-bold uppercase tracking-wider text-ink">
            Filters
          </h2>
          {categoryFilter}
          {priceFilter}
          <label className="flex tap cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={popularOnly}
              onChange={(e) => setPopularOnly(e.target.checked)}
              className="h-5 w-5 rounded border-input-border accent-[rgb(var(--accent))]"
            />
            <span>Popular only</span>
          </label>
          <Button variant="outline" size="sm" className="w-full" onClick={resetFilters}>
            Reset filters
          </Button>
        </aside>

        <section aria-labelledby="browse-results-title">
          {/* Every card title is an h3; without this the outline jumped
              h1 → h3 (the Filters h2 is display:none below lg). */}
          <h2 id="browse-results-title" className="sr-only">
            Services
          </h2>
          {filtered.length === 0 ? (
            <EmptyState
              art="no-results"
              title="No services match those filters"
              description="Try widening the price range or clearing a category."
              action={
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {filtered.slice(0, visible).map((service) => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    categorySlug={service.categorySlug}
                    subcategorySlug={service.subcategorySlug}
                  />
                ))}
              </div>
              {filtered.length > visible && (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline"
                    onClick={() => setVisible((v) => v + PAGE_SIZE)}
                    className="min-w-56"
                  >
                    Show {Math.min(PAGE_SIZE, filtered.length - visible)} more
                    <span className="ml-2 font-mono-utility text-xs tabular-nums text-muted">
                      {filtered.length - visible} left
                    </span>
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* The filter sheet was a hand-rolled fixed overlay with no focus trap.
          BottomSheet is a native <dialog>: trap, Esc, inert background, and
          drag-to-dismiss. */}
      <BottomSheet
        open={showFilters}
        onClose={() => setShowFilters(false)}
        title="Filters"
        footer={
          <div className="flex gap-3">
            <Button variant="outline" size="sm" className="flex-1" onClick={resetFilters}>
              Reset
            </Button>
            <Button aria-live="polite" size="sm" className="flex-1" onClick={() => setShowFilters(false)}>
              Show {filtered.length} {filtered.length === 1 ? 'service' : 'services'}
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {categoryFilter}
          {priceFilter}
        </div>
      </BottomSheet>
    </div>
  );
}
