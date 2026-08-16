import { Skeleton, ServiceCardSkeleton, FilterBarSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="relative min-h-screen bg-bg">
      <main className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6">
        {/* Breadcrumb + back link */}
        <div className="mb-3 flex items-center gap-2 text-xs">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-12" />
          ))}
        </div>
        <Skeleton className="mb-4 h-4 w-32" />

        {/* Hero card */}
        <section className="mb-8 rounded-3xl border border-input-border bg-white p-6 shadow-sm lg:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="order-first w-full shrink-0 overflow-hidden rounded-2xl bg-bg lg:order-last lg:w-[42%]">
              <Skeleton className="aspect-[21/9] h-auto w-full rounded-2xl lg:aspect-[16/10]" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
              <div className="flex items-start gap-4">
                <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
                <div className="min-w-0 space-y-2">
                  <Skeleton className="h-8 w-56" />
                  <Skeleton className="h-4 w-96 max-w-full" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Skeleton className="h-7 w-28 rounded-lg" />
                <Skeleton className="h-4 w-40" />
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-40 rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Rail + content */}
        <div className="lg:grid lg:grid-cols-[220px_1fr] xl:grid-cols-[220px_1fr_320px] lg:gap-8 lg:items-start">
          <aside className="hidden lg:block space-y-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </aside>

          <div className="min-w-0">
            {/* Filter bar */}
            <FilterBarSkeleton
              inputs={3}
              className="sticky top-0 z-30 mb-6 -mx-4 px-4 py-3 lg:mx-0 lg:rounded-2xl lg:px-4"
            />

            {/* Service cards grid */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <ServiceCardSkeleton key={i} />
              ))}
            </div>
          </div>

          {/* Cart sidebar (desktop) */}
          <aside className="hidden xl:block">
            <div className="card space-y-3 p-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-12 rounded-full" />
              </div>
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          </aside>
        </div>

        {/* Provider strip */}
        <section className="mb-14">
          <Skeleton className="mb-4 h-6 w-72" />
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-64 shrink-0 rounded-2xl" />
            ))}
          </div>
        </section>

        {/* Ratings histogram */}
        <section className="mb-14">
          <Skeleton className="mb-4 h-6 w-64" />
          <div className="card space-y-4 p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-24" />
              <div className="flex-1 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-2 w-full rounded-full" />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ accordion */}
        <section className="mb-14 max-w-3xl">
          <Skeleton className="mb-4 h-6 w-56" />
          <div className="divide-y divide-hairline border-t border-hairline">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 py-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
