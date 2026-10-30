'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, Trash2 } from 'lucide-react';
import { BottomSheet } from '@urban-assist/ui';
import { pence, quote } from '@urban-assist/lib';
import { CANCELLATION_POLICY, formatDuration } from '@urban-assist/utils';
import { cartDurationMins, cartSubtotalPence, useCart, cartItemLabel } from '../cart-context';
import { StickyActionBar } from '../sticky-action-bar';
import { RecommendedAddons } from './recommended-addons';

export function MobileBookingSummary() {
  const { cart, addons, hydrated, removeFromCart, removeAddon } = useCart();
  const [open, setOpen] = React.useState(false);
  const totals = cart ? quote(cartSubtotalPence(cart, addons)) : null;
  const count = 1 + addons.length;

  if (!hydrated || !cart || !totals) return null;

  return (
    <>
      {/* above-tabbar + safeArea={false}: --tabbar-clearance is a bare 3.5rem
          and the tab bar already pads the safe-area inset, so adding it here
          too double-inset the bar on notched phones (UA-52). */}
      <StickyActionBar
        bottomClassName="above-tabbar"
        safeArea={false}
        maxWidthClassName="max-w-xl"
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="tap min-w-0 flex-1 text-left"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="block text-caption font-semibold text-muted">
            {count} service{count === 1 ? '' : 's'} · tap to review
          </span>
          <span className="block truncate font-mono-utility text-lead font-extrabold tabular-nums text-ink">
            {pence(totals.total_pence)}
          </span>
        </button>
        <Link
          href={`/book/${cart.id}`}
          className="tap inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-body-sm font-bold text-on-accent shadow-card"
        >
          Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </StickyActionBar>

      {/* BottomSheet, not a hand-rolled overlay: the previous version had no
          focus trap, so keyboard focus walked out of the sheet into the page
          behind it. The primitive is a native <dialog> — trap, Esc, inert
          background and top-layer stacking come free — and it now carries
          drag-to-dismiss. */}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Your booking"
        description={`${count} service${count === 1 ? '' : 's'} selected`}
        footer={
          <>
            <Link
              href={`/book/${cart.id}`}
              className="tap flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-on-accent shadow-card"
            >
              Continue booking <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="mt-3 text-center text-caption leading-4 text-muted">
              {CANCELLATION_POLICY}
            </p>
          </>
        }
      >
        <div className="rounded-2xl bg-surface-sunk p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-body font-extrabold text-ink">{cartItemLabel(cart)}</p>
              <p className="mt-1 text-meta text-muted">
                We&apos;ll match a vetted professional for your slot
              </p>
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
          {addons.length > 0 && (
            <ul className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-meta">
              {addons.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-ink">+ {cartItemLabel(a)}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono-utility text-ink">{pence(a.pricePence)}</span>
                    <button
                      type="button"
                      onClick={() => removeAddon(a.id)}
                      aria-label={`Remove ${a.title} from booking`}
                      className="tap grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-white hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
            <span className="inline-flex items-center gap-1.5 text-meta text-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDuration(cartDurationMins(cart, addons))}
            </span>
            <span className="font-mono-utility text-base font-extrabold tabular-nums text-ink">
              {pence(totals.total_pence)}
            </span>
          </div>
        </div>

        <RecommendedAddons compact />

        <div className="mt-5 flex items-center justify-between text-body font-extrabold text-ink">
          <span>Total</span>
          <span className="font-mono-utility tabular-nums">{pence(totals.total_pence)}</span>
        </div>
      </BottomSheet>
    </>
  );
}
