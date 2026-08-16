import { Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-6 text-center">
      <Skeleton className="h-16 w-16 rounded-2xl" />
      <Skeleton className="mt-6 h-8 w-72 max-w-full" />
      <Skeleton className="mt-2 h-4 w-96 max-w-full" />
      <Skeleton className="mt-8 h-12 w-40 rounded-lg" />
    </div>
  );
}
