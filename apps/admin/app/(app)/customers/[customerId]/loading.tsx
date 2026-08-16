import { PageHeaderSkeleton, StatsRowSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-52" subtitleWidth="w-64" action />
      <StatsRowSkeleton tiles={3} cols="grid-cols-2 md:grid-cols-3" />
      <TableSkeleton rows={6} cols={4} />
      <TableSkeleton rows={4} cols={3} />
    </div>
  );
}
