import { PageSkeleton } from '@urban-assist/ui';

// Fallback loading state for every dashboard route without its own
// loading.tsx (home, services, cart, reviews, referrals, …) — gives instant
// navigation feedback while server data loads.
export default function Loading() {
  return <PageSkeleton variant="tile" rows={6} />;
}
