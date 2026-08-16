import { PageHeaderSkeleton, FormSkeleton, Skeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-64" subtitleWidth="w-48" action />
      <Skeleton className="h-4 w-72" />
      <FormSkeleton fields={4} />
    </div>
  );
}
