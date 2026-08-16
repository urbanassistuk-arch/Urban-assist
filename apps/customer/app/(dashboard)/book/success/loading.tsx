import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6 py-6 pb-24 lg:pb-6 max-w-xl mx-auto text-center">
      <div className="flex justify-center">
        <Skeleton className="h-20 w-20 rounded-full" />
      </div>

      <div className="space-y-2">
        <Skeleton className="mx-auto h-7 w-56" />
        <Skeleton className="mx-auto h-4 w-80" />
      </div>

      <div className="card space-y-4 p-5 text-left shadow-card">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="space-y-3.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3">
              <Skeleton className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="hidden lg:flex gap-3 justify-center pt-2">
        <Skeleton className="h-11 w-36 rounded-xl" />
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl lg:hidden" />
    </div>
  );
}
