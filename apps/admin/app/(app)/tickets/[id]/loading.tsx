import { PageHeaderSkeleton, Skeleton, ChatThreadSkeleton } from '@urban-assist/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton titleWidth="w-56" subtitleWidth="w-40" action />
      <div className="grid gap-6 lg:grid-cols-[1fr,320px] lg:items-start">
        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="mt-2 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-3/4" />
          </div>
          <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
            <Skeleton className="mb-4 h-4 w-32" />
            <ChatThreadSkeleton messages={5} />
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-2 h-3.5 w-40" />
          </div>
          <div className="rounded-2xl border border-hairline bg-white p-5 shadow-card">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="mt-3 h-10 w-full rounded-xl" />
            <Skeleton className="mt-2 h-10 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
