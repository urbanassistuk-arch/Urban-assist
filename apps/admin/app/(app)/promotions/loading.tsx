import { PageHeaderSkeleton, StatsRowSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-52" subtitleWidth="w-72" action />
      <StatsRowSkeleton tiles={4} cols="grid-cols-2 lg:grid-cols-4" />
      <TableSkeleton rows={6} cols={5} />
    </div>
  );
}
