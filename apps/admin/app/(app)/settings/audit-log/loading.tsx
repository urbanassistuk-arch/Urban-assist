import { PageHeaderSkeleton, FilterBarSkeleton, TableSkeleton } from '@urban-assist/ui';

// /settings/audit-log re-exports the audit log page — same skeleton.
export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-40" subtitleWidth="w-64" action />
      <FilterBarSkeleton inputs={4} />
      <TableSkeleton rows={8} cols={5} />
    </div>
  );
}
