import { Skeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden items-center justify-center lg:flex relative overflow-hidden bg-[#F9F9F9]">
        <Skeleton className="h-full w-full" rounded="none" />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12 pb-28 lg:pb-12">
        <div className="mb-8 space-y-2">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-[34px] w-[34px] rounded-xl" />
            <Skeleton className="h-5 w-32" />
          </div>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
        <FormSkeleton fields={2} />
        <Skeleton className="mx-auto mt-8 h-3 w-64" />
      </div>
    </div>
  );
}
