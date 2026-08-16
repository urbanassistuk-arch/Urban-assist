import {
  PageHeaderSkeleton,
  FilterBarSkeleton,
  ScheduleGridSkeleton,
  TableSkeleton,
} from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-48" subtitleWidth="w-72" action />
      <FilterBarSkeleton inputs={3} />
      <ScheduleGridSkeleton days={7} rows={4} className="grid-cols-1 md:grid-cols-7" />
      <TableSkeleton rows={4} cols={3} />
    </div>
  );
}
