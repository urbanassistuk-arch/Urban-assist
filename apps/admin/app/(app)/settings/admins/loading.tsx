import { PageHeaderSkeleton, TableSkeleton } from '@urban-assist/ui';

// /settings/admins re-exports the staff roles page — same skeleton.
export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-48" subtitleWidth="w-72" action />
      <TableSkeleton rows={6} cols={4} />
    </div>
  );
}
