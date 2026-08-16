import { PageHeaderSkeleton, Skeleton, ListItemSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-72" />
      <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-2 h-3.5 w-64" />
        <Skeleton className="mt-2 h-3.5 w-52" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <ListItemSkeleton key={i} variant="list" />
        ))}
      </div>
    </div>
  );
}
