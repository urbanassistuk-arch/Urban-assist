import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { formatOperatingCityList, SUPPORT_EMAIL } from '@urban-assist/utils';

const ACTIVE_CITIES = formatOperatingCityList();

export const metadata = {
  title: 'Coming Soon',
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ postcode?: string }>;
}

export default async function ComingSoonPage(props: Props) {
  const searchParams = await props.searchParams;
  const postcode = searchParams.postcode?.toUpperCase();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-bg px-6 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-accent/10">
        <MapPin className="h-8 w-8 text-accent" aria-hidden />
      </span>
      <h1 className="mt-6 text-title-md font-extrabold text-ink">
        {postcode ? `We don't cover ${postcode} yet` : 'Coming soon'}
      </h1>
      {/* No waitlist form exists, so the page must not promise one. Email is the
          one route that works, and it is the primary action. */}
      <p className="mt-2 max-w-sm text-sm text-muted">
        {postcode
            ? `We currently cover ${ACTIVE_CITIES}. Email ${SUPPORT_EMAIL} and we'll tell you the moment we launch in your area.`
            : "We're working hard to bring this feature to life. Check back soon."}
      </p>

      <div className="mt-8 flex w-full max-w-sm flex-col gap-3">
        {postcode && (
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Launch in ${postcode}`)}`}
            className="tap inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-bold text-on-accent transition hover:bg-accent-hover"
          >
            Email {SUPPORT_EMAIL}
          </a>
        )}
        <Link
          href="/"
          className={
            postcode
              ? 'tap inline-flex items-center justify-center rounded-xl border border-hairline bg-white px-6 py-3 text-sm font-bold text-ink transition hover:bg-bg'
              : 'tap inline-flex items-center justify-center rounded-xl bg-accent px-6 py-3 text-sm font-bold text-on-accent transition hover:bg-accent-hover'
          }
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
