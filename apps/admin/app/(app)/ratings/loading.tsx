import { PageHeaderSkeleton, FilterBarSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-44" subtitleWidth="w-64" action />
      <FilterBarSkeleton inputs={2} />
      <TableSkeleton rows={8} cols={4} />
    </div>
  );
}
