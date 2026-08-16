import { PageHeaderSkeleton, FilterBarSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-44" subtitleWidth="w-72" action />
      <FilterBarSkeleton inputs={3} />
      <TableSkeleton rows={8} cols={5} />
    </div>
  );
}
