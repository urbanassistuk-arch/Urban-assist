import { Skeleton, StatsRowSkeleton, ListItemSkeleton } from '@urban-assist/ui';

// Provider dashboard fallback — mirrors the real page: header + status toggle,
// stats grid (2-col mobile / 3-col desktop), weekly earnings chart (desktop) +
// compact mobile chart, then today's schedule list.
export default function Loading() {
  return (
    <div className="space-y-4 py-2">
      <header className="flex items-center justify-between">
        <div className="space-y-1">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-7 w-48" />
        </div>
        <Skeleton className="h-9 w-32 rounded-full" />
      </header>

      <StatsRowSkeleton tiles={3} cols="grid-cols-2 gap-3 sm:grid-cols-3" />

      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="card space-y-2 !p-3 shadow-card">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>

      {/* Weekly earnings chart: desktop + mobile variants */}
      <div className="card hidden p-5 shadow-card lg:block">
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="flex h-40 items-end justify-between gap-2 px-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton
              key={i}
              className="w-6 rounded-t"
              style={{ height: `${40 + ((i * 37) % 60)}%` }}
            />
          ))}
        </div>
      </div>
      <div className="card p-4 shadow-card lg:hidden">
        <div className="mb-3 flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="flex h-28 items-end justify-between gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton
              key={i}
              className="w-full max-w-5 rounded-t"
              style={{ height: `${40 + ((i * 37) % 60)}%` }}
            />
          ))}
        </div>
      </div>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <ListItemSkeleton key={i} variant="list" />
          ))}
        </div>
      </section>
    </div>
  );
}
