import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-24 lg:pb-10">
      <header className="space-y-1">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-72" />
      </header>
      <FormSkeleton fields={3} />
    </div>
  );
}
