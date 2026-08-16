import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6 py-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-5 w-32" />
        <div className="w-10" />
      </div>

      {/* Hero banner */}
      <Skeleton className="h-48 w-full rounded-2xl md:h-60" />

      {/* Mission */}
      <div className="space-y-2.5">
        <Skeleton className="h-3 w-24" />
        <div className="card space-y-2 p-5 shadow-card">
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>

      {/* Stats: 3-col desktop, 2x2 mobile */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-28" />
        <div className="hidden lg:grid grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card space-y-2 p-5 text-center shadow-card">
              <Skeleton className="mx-auto h-5 w-5" />
              <Skeleton className="mx-auto h-7 w-24" />
              <Skeleton className="mx-auto h-3 w-20" />
            </div>
          ))}
        </div>
        <div className="grid lg:hidden grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card space-y-2 p-4 text-center shadow-card">
              <Skeleton className="mx-auto h-5 w-20" />
              <Skeleton className="mx-auto h-3 w-16" />
            </div>
          ))}
        </div>
      </div>

      {/* Join card */}
      <div className="space-y-2.5 pb-8">
        <Skeleton className="h-3 w-28" />
        <div className="card flex flex-col items-center gap-4 p-5 shadow-card md:flex-row md:justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-xl md:w-36" />
        </div>
      </div>
    </div>
  );
}
