import { PageHeaderSkeleton, FormSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-40" subtitleWidth="w-96" action />
      <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
        <FormSkeleton fields={3} />
      </div>
    </div>
  );
}
