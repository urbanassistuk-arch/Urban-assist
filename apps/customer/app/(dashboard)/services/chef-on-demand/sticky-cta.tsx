'use client';
// Mobile-only sticky callback bar. Desktop has a CTA in every section, so the
// bar only floats on phones (above the tab bar) and steps out of the way while
// the Register form is on screen: tapping it there would navigate to /book and
// throw away whatever the visitor had typed.
import * as React from 'react';
import Link from 'next/link';
import { PhoneCall } from 'lucide-react';
import { BOOK_PATH } from './data';

export function StickyCta({ weekCount, phone }: { weekCount: number; phone?: string }) {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    const form = document.getElementById('register');
    if (!form || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setHidden(entry.isIntersecting), {
      rootMargin: '0px 0px -10% 0px',
    });
    io.observe(form);
    return () => io.disconnect();
  }, []);

  return (
    <div
      aria-label="Sticky booking action"
      aria-hidden={hidden}
      style={{
        transform: hidden ? 'translateY(115%)' : 'translateY(0%)',
        visibility: hidden ? 'hidden' : 'visible',
        transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1), visibility 300ms',
      }}
      className={`fixed inset-x-0 bottom-0 z-sticky border-t border-white/10 bg-black/90 px-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-md lg:hidden ${
        hidden ? 'pointer-events-none' : ''
      }`}
    >
      <div className="mx-auto flex max-w-page items-center justify-between gap-3">
        <p className="min-w-0 text-[12px] leading-snug text-white/60">
          <span className="block font-medium text-white/85">Free to enquire</span>
          {weekCount >= 3 ? `${weekCount} events requested this week` : 'Fixed price on the call'}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="tap inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/[0.16] px-4 text-[13px] font-semibold text-white/90"
            >
              Call us
            </a>
          )}
          <Link
            href={BOOK_PATH}
            tabIndex={hidden ? -1 : undefined}
            style={{ backgroundImage: 'linear-gradient(135deg, #C9A227, #a87f1c)' }}
            className="tap inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold text-black transition active:scale-[0.99]"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Request callback
          </Link>
        </div>
      </div>
    </div>
  );
}
