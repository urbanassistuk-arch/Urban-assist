'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, ShoppingCart, Trash2, X } from 'lucide-react';
import { pence, quote } from '@urban-assist/lib';
import { CANCELLATION_POLICY } from '@urban-assist/utils';
import { useCart } from '../cart-context';
import { StickyActionBar } from '../sticky-action-bar';

export function MobileBookingSummary() {
  const { cart, hydrated, removeFromCart } = useCart();
  const [open, setOpen] = React.useState(false);
  const totals = cart ? quote(cart.pricePence) : null;

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!hydrated || !cart || !totals) return null;

  return (
    <>
      <StickyActionBar
        bottomClassName="bottom-[var(--tabbar-clearance)]"
        maxWidthClassName="max-w-xl"
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="tap min-w-0 flex-1 text-left"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="block text-[11px] font-semibold text-muted">
            1 service · tap to review
          </span>
          <span className="block truncate font-mono-utility text-[17px] font-extrabold text-ink">
            {pence(totals.total_pence)}
          </span>
        </button>
        <Link
          href={`/book/${cart.id}`}
          className="tap inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[13px] font-bold text-on-accent shadow-card"
        >
          Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </StickyActionBar>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end bg-ink/55 backdrop-blur-sm xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-booking-title"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 shadow-hero"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto h-1.5 w-12 rounded-full bg-hairline" />
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-sunk text-ink">
                  <ShoppingCart className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="mobile-booking-title" className="text-[17px] font-extrabold text-ink">
                    Your booking
                  </h2>
                  <p className="text-[11px] text-muted">One service selected</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close booking summary"
                className="tap grid h-12 w-12 place-items-center rounded-full bg-bg text-muted"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 rounded-2xl bg-surface-sunk p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-extrabold text-ink">{cart.title}</p>
                  <p className="mt-1 text-[12px] text-muted">We&apos;ll match a vetted professional for your slot</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    removeFromCart();
                    setOpen(false);
                  }}
                  aria-label={`Remove ${cart.title} from booking`}
                  className="tap grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-white hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
                <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {Math.round((cart.durationMins / 60) * 10) / 10} hrs
                </span>
                <span className="font-mono-utility text-[16px] font-extrabold text-ink">
                  {pence(totals.total_pence)}
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between text-[15px] font-extrabold text-ink">
              <span>Total</span>
              <span className="font-mono-utility">{pence(totals.total_pence)}</span>
            </div>
            <Link
              href={`/book/${cart.id}`}
              className="tap mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-on-accent shadow-card"
            >
              Continue booking <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="mt-3 text-center text-[11px] leading-4 text-muted">
              {CANCELLATION_POLICY}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
