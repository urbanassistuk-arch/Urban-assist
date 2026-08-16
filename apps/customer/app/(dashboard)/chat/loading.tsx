import { PageSkeleton } from '@urban-assist/ui';

// /chat redirects to /messages; the skeleton only shows for the instant the
// server stream resolves, so a minimal fallback is enough.
export default function Loading() {
  return <PageSkeleton variant="thread" rows={3} withHeader={false} />;
}
