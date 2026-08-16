import { Skeleton, ServiceCardSkeleton } from '@urban-assist/ui';

// Home landing fallback — mirrors the page's mobile/desktop split: a dark
// intro hero + category tiles on mobile (MobileHome), hero + category grid +
// service cards on desktop. Same lg: branches as the real page so breakpoints
// match and there is no layout shift when content arrives.
export default function Loading() {
  return (
    <div className="min-h-dvh bg-bg">
      {/* Mobile home tree */}
      <div className="lg:hidden">
        <div className="relative flex min-h-[62dvh] flex-col justify-end overflow-hidden bg-ink px-4 pb-5">
          <div className="max-w-md space-y-3">
            <Skeleton className="h-3.5 w-44 bg-white/25" />
            <Skeleton className="h-8 w-64 max-w-full bg-white/25" />
            <Skeleton className="h-12 w-full rounded-xl bg-white/20" />
            <Skeleton className="h-3.5 w-52 bg-white/20" />
          </div>
        </div>
        <div className="space-y-6 px-4 py-6">
          <div className="flex gap-2.5 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex w-24 shrink-0 flex-col items-center gap-2">
                <Skeleton className="h-14 w-14 rounded-2xl" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </div>

      {/* Desktop home tree */}
      <div className="hidden lg:block">
        <Skeleton className="h-80 w-full rounded-3xl" />
        <div className="mx-auto max-w-page space-y-10 px-6 py-10">
          <div className="grid grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="card flex flex-col items-center gap-2 p-5 shadow-card">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
          <Skeleton className="h-36 w-full rounded-2xl" />
          <div>
            <Skeleton className="mb-4 h-6 w-48" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <ServiceCardSkeleton key={i} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
