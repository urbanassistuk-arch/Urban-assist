import { PageHeaderSkeleton, DetailSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-52" subtitleWidth="w-40" action />
      <DetailSkeleton />
      <TableSkeleton rows={5} cols={4} />
    </div>
  );
}
