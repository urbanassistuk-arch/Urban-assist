import { PageHeaderSkeleton, Skeleton, DetailSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-48" action />
      <DetailSkeleton />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="space-y-2 rounded-2xl border border-hairline bg-white p-4 shadow-card"
          >
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
