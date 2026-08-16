import { PageHeaderSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-32" subtitleWidth="w-64" />
      <div className="space-y-8">
        {Array.from({ length: 3 }).map((_, i) => (
          <section key={i} className="space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <div className="overflow-hidden rounded-2xl border border-hairline bg-white shadow-card">
              {Array.from({ length: 5 }).map((_, j) => (
                <div
                  key={j}
                  className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-3.5 last:border-0"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-4 w-4" />
                    <Skeleton className="h-4 w-36" />
                  </div>
                  <Skeleton className="h-4 w-4" />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
