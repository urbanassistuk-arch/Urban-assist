import { PageHeaderSkeleton, FormSkeleton, TableSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-44" subtitleWidth="w-64" />
      <FormSkeleton fields={3} />
      <TableSkeleton rows={6} cols={4} />
    </div>
  );
}
