'use client';
import Link from 'next/link';
import { Button } from '@urban-assist/ui';

export function OfflineActions() {
  return (
    <div className="mt-6 flex flex-wrap justify-center gap-2">
      <Button onClick={() => window.location.reload()}>Try again</Button>
      <Link
        href="/"
        className="tap inline-flex items-center rounded-xl border border-hairline bg-white px-4 text-sm font-bold text-ink hover:bg-bg"
      >
        Back to home
      </Link>
    </div>
  );
}
