import { Skeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-8 max-w-4xl mx-auto py-2">
      {/* Header */}
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-96" />
      </div>

      {/* Hero gift card */}
      <div className="card relative space-y-4 p-8 shadow-card">
        <div className="space-y-3">
          <Skeleton className="h-6 w-72" />
          <Skeleton className="h-4 w-80" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Skeleton className="h-12 flex-1 rounded-2xl" />
          <Skeleton className="h-12 w-36 rounded-2xl" />
        </div>
      </div>

      {/* Share triggers */}
      <div className="hidden md:grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-2xl" />
        ))}
      </div>

      {/* History table */}
      <div className="space-y-3">
        <Skeleton className="h-5 w-44" />
        <TableSkeleton rows={4} cols={3} />
      </div>
    </div>
  );
}
