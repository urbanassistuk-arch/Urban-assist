import { Skeleton, FormSkeleton, CardSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl py-4 pb-36 lg:py-6 lg:pb-8">
      {/* Title */}
      <div className="mb-5 space-y-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>

      {/* Progress steps — three, matching STEPS in book-flow */}
      <div className="mb-6 flex items-center gap-1 sm:gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            {i < 2 && <Skeleton className="h-0.5 w-full max-w-[40px] sm:max-w-[64px]" />}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        {/* Main column */}
        <div className="min-w-0 space-y-4">
          {/* Service summary card — customers book a service, not a person, so no avatar */}
          <CardSkeleton lines={2} />
          {/* Booking form */}
          <FormSkeleton fields={4} />
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="card space-y-3 p-5 shadow-card">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
          <div className="card space-y-3 p-5 shadow-card">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
}
