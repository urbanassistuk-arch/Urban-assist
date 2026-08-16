import { PageHeaderSkeleton, Skeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-40" subtitleWidth="w-72" action />
      <Skeleton className="h-11 w-full rounded-xl" />
      {Array.from({ length: 3 }).map((_, i) => (
        <section key={i} className="space-y-2">
          <Skeleton className="h-4 w-48" />
          <TableSkeleton rows={3} cols={3} />
        </section>
      ))}
    </div>
  );
}
