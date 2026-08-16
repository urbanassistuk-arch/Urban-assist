import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="py-2">
      <div className="mb-2 lg:mb-4">
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="card space-y-5 p-5 shadow-card">
        {/* Booking + provider header */}
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        {/* Rating stars */}
        <div className="flex gap-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-8 rounded-lg" />
          ))}
        </div>
        <FormSkeleton fields={2} />
      </div>
    </div>
  );
}
