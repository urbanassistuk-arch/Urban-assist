import { PageHeaderSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-72" action />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-hairline bg-white p-5 shadow-card"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-36" />
          </div>
        ))}
      </div>
    </div>
  );
}
