import { BookingCardSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-4" role="status" aria-busy="true">
      <div className="space-y-2 mb-6">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <BookingCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
