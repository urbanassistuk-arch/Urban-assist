import { Skeleton, ListItemSkeleton } from '@urban-assist/ui';

// Provider dashboard fallback — mirrors the field-ergonomic tree:
// Header (greeting + desktop-only switch pill) → Hero block (tonal) →
// Metric ribbon (3-up divide-x) → Offers row → Chart (tonal) → Schedule list.
export default function Loading() {
  return (
    <div className="space-y-4 py-2 pb-24 lg:pb-0">
      <header className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="hidden h-9 w-28 rounded-full lg:block" />
      </header>

      {/* Hero block (tonal, borderless) with two Skeleton lines */}
      <div className="rounded-2xl bg-surface-sunk p-5 space-y-3">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-9 w-36" />
      </div>

      {/* Metric ribbon: three inline skeleton cells */}
      <div className="grid grid-cols-3 divide-x divide-hairline">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5 px-3">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-6 w-12" />
          </div>
        ))}
      </div>

      {/* One row skeleton for pending offers */}
      <div className="flex items-center justify-between border-y border-hairline py-3">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-4" />
      </div>

      {/* Weekly earnings chart skeleton (tonal) */}
      <div className="rounded-2xl bg-surface-sunk p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="flex h-32 items-end justify-between gap-2 border-b border-hairline pb-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton
              key={i}
              className="w-full max-w-7 rounded-t"
              style={{ height: `${30 + ((i * 37) % 65)}%` }}
            />
          ))}
        </div>
        <div className="flex justify-between pt-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-6" />
          ))}
        </div>
      </div>

      {/* Schedule skeleton */}
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <div className="divide-y divide-hairline">
          {Array.from({ length: 3 }).map((_, i) => (
            <ListItemSkeleton key={i} variant="list" />
          ))}
        </div>
      </section>
    </div>
  );
}
