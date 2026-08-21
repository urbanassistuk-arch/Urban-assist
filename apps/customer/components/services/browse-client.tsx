'use client';
import * as React from 'react';
import Link from 'next/link';
import { Star, SlidersHorizontal, X } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { Card, Badge, Button, EmptyState } from '@urban-assist/ui';
import { miles } from '@urban-assist/utils';
import { personInitials } from '../../lib/customer-display';

interface ServiceItem {
  id: string;
  title: string;
  price_pence: number;
  duration_mins: number;
  category_id: string;
  provider: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    rating_avg: number;
    rating_count: number;
    kyc_status: string;
    location: { lat: number; lng: number } | null;
  };
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

interface BrowseClientProps {
  initialServices: ServiceItem[];
  categoryName: string | null;
  categories: CategoryItem[];
  customerLocation: { lat: number; lng: number } | null;
}

export function BrowseClient({
  initialServices,
  categoryName,
  categories,
  customerLocation,
}: BrowseClientProps) {
  const services = React.useMemo(() => {
    return initialServices.map((s) => {
      const providerLocation = s.provider.location;
      return {
        ...s,
        distanceKm:
          customerLocation && providerLocation
            ? haversineKm(customerLocation, providerLocation)
            : null,
      };
    });
  }, [customerLocation, initialServices]);

  // Filtering states
  // Defaults match "Reset filters" — nothing is excluded until the user narrows.
  const [selectedCats, setSelectedCats] = React.useState<string[]>([]);
  const [maxPrice, setMaxPrice] = React.useState<number>(100);
  const [minRating, setMinRating] = React.useState<number>(0);
  const [maxDistance, setMaxDistance] = React.useState<number>(25);
  
  // Mobile filter sheet visibility
  const [showFiltersMobile, setShowFiltersMobile] = React.useState(false);

  // Filter handlers
  const filteredServices = React.useMemo(() => {
    return services.filter((s) => {
      // Category filter (if selected)
      if (selectedCats.length > 0) {
        // Simple mapping or check
        if (!selectedCats.includes(s.category_id)) return false;
      }
      // Price filter (convert pence to pounds)
      const pricePounds = s.price_pence / 100;
      if (pricePounds > maxPrice) return false;

      // Rating filter
      if (Number(s.provider.rating_avg ?? 0) < minRating) return false;

      // Distance filter
      if (s.distanceKm != null && s.distanceKm * 0.621371 > maxDistance) return false;

      return true;
    });
  }, [services, selectedCats, maxPrice, minRating, maxDistance]);

  const toggleCategory = (slug: string) => {
    setSelectedCats((prev) =>
      prev.includes(slug) ? prev.filter((c) => c !== slug) : [...prev, slug]
    );
  };

  return (
    // /browse runs as a wide (bare) route, so this component owns its own
    // container. max-w-6xl gives the 240px filter rail + 2-up provider grid
    // ~420px per card instead of the 220px that broke the card at 1440.
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-4 sm:px-6 lg:px-10 lg:py-8">
      {/* Title / Info Header */}
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono-utility text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-deep">
            Browse
          </p>
          <h1 className="mt-2 text-[26px] font-extrabold tracking-tight text-ink">
            {categoryName ? categoryName : 'All services'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {filteredServices.length} {filteredServices.length === 1 ? 'provider' : 'providers'} found{customerLocation ? ' near you' : ''}
          </p>
        </div>
        <Link href="/" className="inline-flex min-h-11 items-center px-1 text-xs text-muted hover:text-ink font-semibold shrink-0">
          All categories
        </Link>
      </header>

      {/* MOBILE: Horizontal Scrollable Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none lg:hidden">
        <button
          onClick={() => setShowFiltersMobile(true)}
          className="flex min-h-11 items-center gap-1.5 shrink-0 rounded-full border border-hairline bg-white px-3.5 py-1 text-xs font-medium text-ink transition hover:border-ink"
        >
          <SlidersHorizontal className="h-3 w-3" /> Filters
        </button>

        <button
          onClick={() => setMinRating(minRating === 4 ? 0 : 4)}
          className={`min-h-11 shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition ${
            minRating >= 4 ? 'border-accent bg-accent/10 text-accent-deep-hover' : 'border-hairline bg-white text-muted'
          }`}
        >
          4★+
        </button>

        {customerLocation && (
          <button
            onClick={() => setMaxDistance(maxDistance === 5 ? 20 : 5)}
            className={`min-h-11 shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition ${
              maxDistance <= 5 ? 'border-accent bg-accent/10 text-accent-deep-hover' : 'border-hairline bg-white text-muted'
            }`}
          >
            &lt; 5 Miles
          </button>
        )}

        <button
          onClick={() => setMaxPrice(maxPrice === 30 ? 100 : 30)}
          className={`min-h-11 shrink-0 rounded-full border px-3.5 py-1 text-xs font-bold transition ${
            maxPrice <= 30 ? 'border-accent bg-accent/10 text-accent-deep-hover' : 'border-hairline bg-white text-muted'
          }`}
        >
          &lt; £30
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
        {/* DESKTOP: Sidebar Filters */}
        <aside className="hidden lg:block space-y-6 rounded-xl border border-hairline bg-white p-5 h-fit shadow-card">
          <div className="font-display font-bold text-ink border-b border-hairline pb-2 mb-4">
            FILTERS
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted uppercase tracking-wider">Categories</label>
            <div className="space-y-1.5">
              {categories.map((cat) => (
                <label key={cat.id} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={selectedCats.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                    className="rounded border-hairline text-accent focus:ring-3 focus:ring-accent"
                  />
                  <span>{cat.name}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-muted uppercase tracking-wider">Max Price</label>
              <span className="text-sm font-extrabold text-ink">£{maxPrice}</span>
            </div>
            <input
              aria-label="Maximum price"
              type="range"
              min="10"
              max="100"
              step="5"
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-accent bg-hairline rounded-lg appearance-none h-1"
            />
            <div className="flex justify-between text-[11px] text-muted font-mono-utility">
              <span>£10</span>
              <span>£100</span>
            </div>
          </div>

          {/* Rating */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-muted uppercase tracking-wider">Rating</label>
            <div className="space-y-1.5">
              {[
                { label: '4★ & above', val: 4 },
                { label: '3★ & above', val: 3 },
                { label: 'All Ratings', val: 0 },
              ].map((opt) => (
                <label key={opt.val} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                  <input
                    type="radio"
                    name="rating-filter"
                    checked={minRating === opt.val}
                    onChange={() => setMinRating(opt.val)}
                    className="text-accent focus:ring-3 focus:ring-accent"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Distance */}
          {customerLocation && <div className="space-y-2">
            <label htmlFor="filter-distance" className="text-xs font-bold text-muted uppercase tracking-wider">Distance</label>
            <select
              id="filter-distance"
              value={maxDistance}
              onChange={(e) => setMaxDistance(Number(e.target.value))}
              className="tap w-full rounded-xl border border-hairline bg-white px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
            >
              <option value="2">Within 2 Miles</option>
              <option value="5">Within 5 Miles</option>
              <option value="10">Within 10 Miles</option>
              <option value="25">Within 25 Miles</option>
            </select>
          </div>}

          <Button
            onClick={() => {
              setSelectedCats([]);
              setMaxPrice(100);
              setMinRating(0);
              setMaxDistance(25);
            }}
            variant="outline"
            className="w-full text-xs py-2"
          >
            Clear Filters
          </Button>
        </aside>

        {/* Results Pane */}
        <div className="space-y-4">
          {!filteredServices.length ? (
            <EmptyState
              title="No providers found"
              description="Try adjusting your filters or search query to find available professionals."
            />
          ) : (
            <>
              {/* DESKTOP VIEW: Grid Layout */}
              <ul className="hidden lg:grid grid-cols-2 gap-4">
                {filteredServices.map((s) => (
                  <li key={s.id}>
                    <Card className="flex flex-col justify-between h-full border border-hairline bg-white p-4 rounded-2xl shadow-card transition hover:border-accent">
                      <div className="flex gap-4">
                        {/* Profile Photo */}
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-hairline">
                          {s.provider?.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.provider.avatar_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="grid h-full w-full place-items-center font-bold text-ink">
                              {personInitials(s.provider?.full_name)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="min-w-0 truncate font-display text-base font-bold text-ink">
                              {s.provider?.full_name ?? 'Provider'}
                            </span>
                            {s.provider?.kyc_status === 'approved' && (
                              <Badge tone="success">Verified</Badge>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-muted">{s.title}</div>
                          <div className="mt-2 flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-amber text-amber" />
                            <span className="text-xs font-bold text-ink">
                              {Number(s.provider?.rating_avg ?? 0).toFixed(1)}
                            </span>
                            <span className="text-xs text-muted">
                              ({s.provider?.rating_count ?? 0} reviews)
                            </span>
                          </div>
                        </div>
                      </div>

                      <hr className="my-3 border-hairline" />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-muted uppercase font-mono-utility">
                            {s.distanceKm != null ? 'Rate / Distance' : 'Rate'}
                          </div>
                          <div className="font-mono-utility text-sm font-extrabold text-ink">
                            {pence(s.price_pence)}/hr
                            {s.distanceKm != null ? ` • ${miles(s.distanceKm)}` : ''}
                          </div>
                        </div>
                        <Link href={`/providers/${s.provider.id}`}>
                          <Button size="sm" className="whitespace-nowrap">View profile</Button>
                        </Link>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>

              {/* MOBILE VIEW: Vertical List Layout */}
              <ul className="lg:hidden space-y-3">
                {filteredServices.map((s) => (
                  <li key={s.id}>
                    <Card className="flex items-center gap-4 border border-hairline bg-white p-3 rounded-2xl shadow-card transition hover:border-accent">
                      {/* Photo */}
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-hairline">
                        {s.provider?.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.provider.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <span className="grid h-full w-full place-items-center text-xs font-bold text-ink">
                            {personInitials(s.provider?.full_name)}
                          </span>
                        )}
                      </div>

                      {/* Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-display text-sm font-bold text-ink">
                            {s.provider?.full_name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <span className="flex items-center gap-0.5">
                            <Star className="h-3 w-3 fill-amber text-amber" />
                            {Number(s.provider?.rating_avg ?? 0).toFixed(1)}
                          </span>
                          <span>•</span>
                          <span className="font-mono-utility font-extrabold text-ink">{pence(s.price_pence)}/hr</span>
                          {s.distanceKm != null && (
                            <>
                              <span>•</span>
                              <span>{miles(s.distanceKm)}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <Link href={`/providers/${s.provider.id}`} className="shrink-0">
                        <Button size="sm" variant="outline">
                          VIEW
                        </Button>
                      </Link>
                    </Card>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* MOBILE: Filters Sheet Modal Overlay */}
      {showFiltersMobile && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg px-4 py-6 overflow-y-auto pb-24 lg:hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-hairline pb-4">
            <button
              aria-label="Close filters"
              onClick={() => setShowFiltersMobile(false)}
              className="tap inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden /> Close
            </button>
            <h2 className="font-display text-lg font-bold text-ink">Filters</h2>
            <button
              onClick={() => {
                setSelectedCats([]);
                setMaxPrice(100);
                setMinRating(0);
                setMaxDistance(25);
                setShowFiltersMobile(false);
              }}
              className="text-xs font-semibold text-accent-deep hover:text-accent-deep-hover"
            >
              Reset All
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 space-y-6 py-6">
            {/* Categories */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-muted uppercase tracking-wider">Categories</label>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => {
                  const isSelected = selectedCats.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      onClick={() => toggleCategory(cat.id)}
                      className={`tap rounded-xl border py-2 px-3 text-left text-xs transition ${
                        isSelected
                          ? 'border-accent bg-accent/10 text-accent-deep-hover font-bold'
                          : 'border-hairline bg-white text-ink font-medium'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Price Range */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-muted uppercase tracking-wider">Max Hourly Rate</label>
                <span className="text-sm font-extrabold text-ink">£{maxPrice}</span>
              </div>
              <input
                aria-label="Maximum price"
                type="range"
                min="10"
                max="100"
                step="5"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-accent bg-hairline rounded-lg appearance-none h-1.5"
              />
              <div className="flex justify-between text-[11px] text-muted font-mono-utility">
                <span>£10</span>
                <span>£100</span>
              </div>
            </div>

            {/* Rating */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-muted uppercase tracking-wider">Minimum Rating</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: '4★+', val: 4 },
                  { label: '3★+', val: 3 },
                  { label: 'Any', val: 0 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    onClick={() => setMinRating(opt.val)}
                    className={`tap rounded-xl border py-2 text-center text-xs font-medium transition ${
                      minRating === opt.val
                        ? 'border-ink bg-ink text-bg'
                        : 'border-hairline bg-white text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Distance */}
            {customerLocation && <div className="space-y-3">
              <label className="text-xs font-bold text-muted uppercase tracking-wider">Maximum Distance</label>
              <div className="grid grid-cols-4 gap-2">
                {[2, 5, 10, 25].map((dist) => (
                  <button
                    key={dist}
                    onClick={() => setMaxDistance(dist)}
                    className={`tap rounded-xl border py-2 text-center text-xs font-medium transition ${
                      maxDistance === dist
                        ? 'border-ink bg-ink text-bg'
                        : 'border-hairline bg-white text-ink'
                    }`}
                  >
                    {dist} mi
                  </button>
                ))}
              </div>
            </div>}
          </div>

          {/* Sticky Bottom Apply CTA */}
          <div className="fixed inset-x-0 bottom-0 z-50 border-t border-hairline bg-white/95 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
            <Button
              onClick={() => setShowFiltersMobile(false)}
              size="block"
            >
              APPLY FILTERS ({filteredServices.length} Results)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function haversineKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
) {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(to.lat - from.lat);
  const longitudeDelta = toRadians(to.lng - from.lng);
  const startLatitude = toRadians(from.lat);
  const endLatitude = toRadians(to.lat);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
