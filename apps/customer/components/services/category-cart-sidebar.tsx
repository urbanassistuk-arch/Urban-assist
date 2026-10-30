'use client';

import Link from 'next/link';
import { ArrowRight, CalendarClock, Clock, ShieldCheck, ShoppingCart, Trash2 } from 'lucide-react';
import { pence, quote } from '@urban-assist/lib';
import { Skeleton } from '@urban-assist/ui';
import { CANCELLATION_POLICY, formatDuration } from '@urban-assist/utils';
import { cartDurationMins, cartSubtotalPence, useCart, cartItemLabel } from '../cart-context';
import { RecommendedAddons } from './recommended-addons';

interface CategoryCartSidebarProps {
  categoryName: string;
  popularServiceHref?: string;
}

export function CategoryCartSidebar({
  categoryName,
  popularServiceHref,
}: CategoryCartSidebarProps) {
  const { cart, addons, hydrated, removeFromCart, removeAddon } = useCart();
  const totals = cart ? quote(cartSubtotalPence(cart, addons)) : null;
  const durationMins = cartDurationMins(cart, addons);

  return (
    <aside className="hidden xl:block xl:w-[340px] xl:shrink-0" aria-label="Booking summary">
      <div className="sticky top-24 rounded-2xl border border-input-border bg-white p-5 shadow-card">
        <div className="flex items-center justify-between border-b border-hairline pb-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-sunk text-ink">
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-ink">Your booking</h2>
              <p className="text-caption text-muted">
                {cart ? `${1 + addons.length} service${addons.length ? 's' : ''} · one visit` : 'Build your visit'}
              </p>
            </div>
          </div>
          {cart ? (
            <span className="rounded-full bg-accent/15 px-2.5 py-1 text-caption font-bold text-accent-deep-hover">
              Selected
            </span>
          ) : null}
        </div>

        {!hydrated ? (
          <div className="space-y-3 py-5" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        ) : !cart ? (
          <div className="py-7 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-surface-sunk text-muted">
              <ShoppingCart className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-4 text-body font-extrabold text-ink">
              Select a service to build your booking
            </p>
            <p className="mx-auto mt-1 max-w-[230px] text-meta leading-5 text-muted">
              Compare {categoryName.toLowerCase()} options, then add the one that fits your home.
            </p>
            {popularServiceHref ? (
              <Link
                href={popularServiceHref}
                className="tap mt-4 inline-flex items-center text-meta font-bold text-accent-deep"
              >
                View the most popular service{' '}
                <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="pt-4">
            <div className="rounded-xl bg-surface-sunk p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-ink">{cartItemLabel(cart)}</p>
                  <p className="mt-1 text-meta text-muted">We&apos;ll match a vetted professional for your slot</p>
                </div>
                <button
                  type="button"
                  onClick={removeFromCart}
                  aria-label={`Remove ${cart.title} from booking`}
                  className="tap grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-white hover:text-danger"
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
                          className="tap grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3 text-meta">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDuration(durationMins)}
                </span>
                <span className="font-mono-utility text-body font-extrabold text-ink">
                  {pence(totals!.total_pence)}
                </span>
              </div>
            </div>

            <RecommendedAddons compact />

            <dl className="mt-4 space-y-2 text-meta">
              <div className="flex items-center justify-between text-muted">
                <dt>Service</dt>
                <dd className="font-mono-utility text-ink">{pence(totals!.subtotal_pence)}</dd>
              </div>
              {/* Agent model charges no VAT; a zero row is noise, not disclosure. */}
              {totals!.vat_pence > 0 && (
                <div className="flex items-center justify-between text-muted">
                  <dt>VAT</dt>
                  <dd className="font-mono-utility text-ink">{pence(totals!.vat_pence)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-hairline pt-3 text-body font-extrabold text-ink">
                <dt>Total</dt>
                <dd className="font-mono-utility">{pence(totals!.total_pence)}</dd>
              </div>
            </dl>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-hairline px-3 py-3">
              <CalendarClock
                className="mt-0.5 h-4 w-4 shrink-0 text-accent-deep"
                aria-hidden="true"
              />
              <div>
                <p className="text-meta font-bold text-ink">Choose your slot next</p>
                {/* Windows are platform slots, not a live diary (book-flow says
                    so on the schedule step) — this line must not promise otherwise. */}
                <p className="mt-0.5 text-caption leading-4 text-muted">Pick a 2-hour window next.</p>
              </div>
            </div>

            <Link
              href={`/book/${cart.id}`}
              className="tap mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-body-sm font-bold text-on-accent shadow-card transition hover:bg-accent-hover active:scale-[0.98]"
            >
              Continue booking <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 border-t border-hairline pt-4 text-caption leading-4 text-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success-deep" aria-hidden="true" />
          <span>{CANCELLATION_POLICY}</span>
        </div>
      </div>
    </aside>
  );
}
