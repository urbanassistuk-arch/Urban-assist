import { Skeleton, ProfileSkeleton, ListItemSkeleton, ReviewSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-4 py-2">
      <header className="space-y-1">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-3.5 w-56" />
      </header>

      <ProfileSkeleton />

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <ListItemSkeleton key={i} variant="list" />
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <Skeleton className="h-3.5 w-40" />
        <ReviewSkeleton rows={2} />
      </section>
    </div>
  );
}
