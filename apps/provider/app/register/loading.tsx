import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-lg px-5 py-10">
        <header className="mb-6 space-y-1">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80" />
        </header>
        <FormSkeleton fields={4} />
      </div>
    </div>
  );
}
