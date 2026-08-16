import { PageHeaderSkeleton, StatsRowSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-48" subtitleWidth="w-72" action />
      <StatsRowSkeleton tiles={8} cols="grid-cols-2 md:grid-cols-4 lg:grid-cols-8" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6 lg:grid-cols-12 lg:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="col-span-2 rounded-2xl border border-hairline bg-white p-5 shadow-card md:col-span-3 lg:col-span-6"
          >
            <Skeleton className="h-4 w-36" />
            <Skeleton className="mt-3 h-32 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
