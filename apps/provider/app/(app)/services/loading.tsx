import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <header className="space-y-1">
        <Skeleton className="h-7 w-72" />
        <Skeleton className="h-4 w-96" />
      </header>
      <FormSkeleton fields={4} />
    </div>
  );
}
