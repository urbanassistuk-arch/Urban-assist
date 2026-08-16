import { Skeleton, StatsRowSkeleton, ReviewSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-5 py-2">
      <header className="space-y-1">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-3.5 w-40" />
      </header>

      <StatsRowSkeleton tiles={4} />

      <div className="space-y-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="card !p-4 border-danger/40 bg-danger/5">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="mt-1.5 h-3.5 w-3/4" />
          </div>
        ))}
      </div>

      <section className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <ReviewSkeleton rows={3} />
      </section>
    </div>
  );
}
