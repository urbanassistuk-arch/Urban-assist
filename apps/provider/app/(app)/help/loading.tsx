import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-5 py-2">
      <header className="space-y-1">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-4 w-64" />
      </header>

      <div className="card flex items-center gap-3 !p-4 bg-white shadow-card">
        <Skeleton className="h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-64" />
        </div>
      </div>

      {Array.from({ length: 4 }).map((_, i) => (
        <section key={i} className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, j) => (
              <div
                key={j}
                className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-white px-4 py-3.5"
              >
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
