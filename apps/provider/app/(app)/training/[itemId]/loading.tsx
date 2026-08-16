import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-2 pb-8">
      <Skeleton className="h-4 w-24" />

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-20 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-4 w-full" />
      </header>

      <div className="card space-y-2.5 !p-4 shadow-card">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex justify-between gap-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>

      <FormSkeleton fields={2} />
    </div>
  );
}
