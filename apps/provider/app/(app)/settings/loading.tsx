import { Skeleton, ListItemSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-5 py-2">
      <header>
        <Skeleton className="h-7 w-40" />
      </header>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <ListItemSkeleton key={i} variant="list" />
        ))}
      </div>
      <div className="card space-y-2 !p-4 bg-white shadow-card">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-72" />
      </div>
    </div>
  );
}
