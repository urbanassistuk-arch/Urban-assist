import { Skeleton, ListItemSkeleton, ServiceCardSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <main className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6 lg:pb-16">
      {/* Breadcrumb */}
      <div className="mb-3 flex items-center gap-2 text-xs">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-3 w-12" />
        ))}
      </div>
      <Skeleton className="mb-4 h-4 w-32" />

      <div className="mt-4 flex flex-col gap-8 lg:flex-row">
        {/* Main column */}
        <div className="min-w-0 flex-1">
          {/* Title row + media (desktop) */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-8 w-72 max-w-full" />
                <Skeleton className="h-4 w-80 max-w-full" />
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-16 rounded" />
                </div>
              </div>
            </div>
            <div className="hidden w-full shrink-0 rounded-2xl bg-bg lg:block lg:w-80">
              <Skeleton className="aspect-[4/3] h-auto w-full rounded-2xl" />
            </div>
          </div>

          {/* Inclusions / exclusions */}
          <section className="mt-8 grid gap-6 sm:grid-cols-2">
            {[0, 1].map((col) => (
              <div key={col} className="space-y-2">
                <Skeleton className="h-4 w-36" />
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <Skeleton className="mt-0.5 h-4 w-4 shrink-0" />
                    <Skeleton className="h-3.5 flex-1" />
                  </div>
                ))}
              </div>
            ))}
          </section>

          {/* Providers */}
          <section className="mt-10">
            <Skeleton className="mb-4 h-5 w-64" />
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <ListItemSkeleton key={i} variant="list" />
              ))}
            </div>
          </section>

          {/* Related services */}
          <section className="mt-10">
            <Skeleton className="mb-4 h-5 w-56" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <ServiceCardSkeleton key={i} />
              ))}
            </div>
          </section>
        </div>

        {/* Booking sidebar (desktop) */}
        <aside className="hidden lg:block lg:w-80 lg:shrink-0">
          <div className="card space-y-4 p-5 shadow-card lg:sticky lg:top-20">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <div className="space-y-2 border-t border-hairline pt-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
