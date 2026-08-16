import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>

      <div className="card space-y-4 p-5 shadow-card">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="space-y-3.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4 w-40" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
        <div className="space-y-2 border-t border-hairline pt-3">
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="flex justify-between">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>
      </div>
    </div>
  );
}
