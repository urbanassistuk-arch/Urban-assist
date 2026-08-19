import { Skeleton, ReviewSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6 py-2 pb-8">
      {/* Header */}
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-7 w-48" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[280px_1fr]">
        {/* Sidebar: average + distribution */}
        <aside className="card space-y-4 p-5 shadow-card">
          <div className="space-y-1 text-center lg:text-left">
            <Skeleton className="mx-auto h-3.5 w-24 lg:mx-0" />
            <Skeleton className="mx-auto h-9 w-32 lg:mx-0" />
            <Skeleton className="mx-auto h-3 w-44 lg:mx-0" />
          </div>
          <div className="space-y-2 border-t border-hairline pt-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-3 w-6" />
                <Skeleton className="h-2 flex-1 rounded-full" />
                <Skeleton className="h-3 w-6" />
              </div>
            ))}
          </div>
        </aside>

        {/* Filter row + review cards */}
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <Skeleton className="h-9 w-36 rounded-xl" />
              <Skeleton className="h-9 w-36 rounded-xl" />
            </div>
            <Skeleton className="h-3.5 w-28" />
          </div>
          <ReviewSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}
