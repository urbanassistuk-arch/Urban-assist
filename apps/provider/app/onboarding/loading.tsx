import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 pb-24 lg:pb-10">
      <header className="space-y-1">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80" />
      </header>

      <FormSkeleton fields={3} />

      <div className="card space-y-3 !p-5 bg-white shadow-card">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-3.5 w-72" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
    </div>
  );
}
