import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-4 py-2">
      <Skeleton className="h-4 w-24" />

      <header className="space-y-1">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </header>

      <div className="card flex items-center justify-between !p-4 bg-white shadow-card">
        <div className="space-y-1">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-32" />
        </div>
        <Skeleton className="h-5 w-5" />
      </div>

      <section className="space-y-3">
        <Skeleton className="h-3.5 w-32" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card space-y-2 !p-4 bg-white shadow-card">
              <Skeleton className="h-4 w-40" />
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 4 }).map((_, j) => (
                  <Skeleton key={j} className="h-6 w-20 rounded-full" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
