import { Skeleton, ListItemSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-5 py-2">
      <header className="space-y-1">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-64" />
      </header>

      <div className="card space-y-2 p-4 shadow-card">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
      </div>

      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <ListItemSkeleton key={i} variant="list" />
        ))}
      </div>
    </div>
  );
}
