import { PageHeaderSkeleton, StatsRowSkeleton, TableSkeleton, Skeleton } from '@urban-assist/ui';

// /dashboard re-exports the home dashboard page — same skeleton.
export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-80" action />
      <StatsRowSkeleton tiles={5} cols="grid-cols-2 md:grid-cols-6 lg:grid-cols-12" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6 lg:grid-cols-12 lg:gap-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="col-span-2 rounded-2xl border border-hairline bg-white p-5 shadow-card md:col-span-3 lg:col-span-6"
          >
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-3 h-3.5 w-64" />
            <Skeleton className="mt-2 h-3.5 w-56" />
          </div>
        ))}
      </div>
      <TableSkeleton rows={4} cols={4} />
    </div>
  );
}
