import { PageHeaderSkeleton, TableSkeleton } from '@urban-assist/ui';

// /providers/applications re-exports the KYC queue page — same skeleton.
export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-52" subtitleWidth="w-64" action />
      <TableSkeleton rows={6} cols={4} />
    </div>
  );
}
