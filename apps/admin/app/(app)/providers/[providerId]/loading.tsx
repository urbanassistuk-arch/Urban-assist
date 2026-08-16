import { PageHeaderSkeleton, StatsRowSkeleton, TableSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-48" action />
      <StatsRowSkeleton tiles={4} cols="grid-cols-2 md:grid-cols-4" />
      <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
      </div>
      <TableSkeleton rows={6} cols={4} />
    </div>
  );
}
