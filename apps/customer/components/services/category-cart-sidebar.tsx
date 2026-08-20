'use client';

import Link from 'next/link';
import {
  ShoppingBag,
  Clock,
  Trash2,
  ArrowRight,
  ShieldCheck,
  BadgePoundSterling,
  CalendarCheck,
} from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { Skeleton } from '@urban-assist/ui';
import { CANCELLATION_POLICY } from '@urban-assist/utils';
import { useCart } from '../cart-context';

interface CategoryCartSidebarProps {
  categoryName: string;
}

export function CategoryCartSidebar({ categoryName }: CategoryCartSidebarProps) {
  const { cart, hydrated, removeFromCart } = useCart();

  return (
    <aside className="hidden xl:block xl:w-[320px] xl:shrink-0">
      <div className="sticky top-20 space-y-4">
        {/* Cart Container Card */}
        <div className="rounded-2xl border border-input-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-bg text-ink">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-[15px] font-extrabold text-ink">Your Cart</h2>
            </div>
            {cart && (
              <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono-utility text-[11px] font-bold text-accent-deep-hover">
                1 item
              </span>
            )}
          </div>

          {!hydrated ? (
            <div className="space-y-3 py-4" aria-busy="true">
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ) : !cart ? (
            /* Empty State */
            <div className="py-6 text-center">
              <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-bg text-muted">
                <ShoppingBag className="h-6 w-6 opacity-60" aria-hidden="true" />
              </div>
              <p className="text-[14px] font-bold text-ink">No items in your cart</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Select a service from {categoryName.toLowerCase()} to customize and book.
              </p>
            </div>
          ) : (
            /* Populated Cart Item */
            <div className="py-4">
              <div className="rounded-xl border border-hairline bg-bg/50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-extrabold text-ink">{cart.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      with {cart.providerName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={removeFromCart}
                    aria-label="Remove item from cart"
                    className="shrink-0 p-1 text-muted transition hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2 text-[12px]">
                  <span className="flex items-center gap-1 text-muted">
                    <Clock className="h-3 w-3" />~{Math.round((cart.durationMins / 60) * 10) / 10}{' '}
                    hrs
                  </span>
                  <span className="font-mono-utility text-[14px] font-extrabold text-ink">
                    {pence(cart.pricePence)}
                  </span>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="mt-4 space-y-1.5 border-t border-hairline pt-3 text-[12px]">
                <div className="flex items-center justify-between text-muted">
                  <span>Service item</span>
                  <span className="font-mono-utility text-ink">{pence(cart.pricePence)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-hairline pt-2 text-[14px] font-extrabold text-ink">
                  <span>Total</span>
                  <span className="font-mono-utility text-[16px] text-ink">
                    {pence(cart.pricePence)}
                  </span>
                </div>
              </div>

              {/* Checkout CTA */}
              <Link
                href={`/book/${cart.id}`}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-center text-[13px] font-bold text-on-accent shadow-sm transition hover:bg-accent-hover active:scale-[0.98]"
              >
                Proceed to checkout <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <p className="mt-2 text-center text-[11px] text-muted">
                Pay by card or cash — price confirmed before you pay
              </p>
            </div>
          )}
        </div>

        {/* Urban Assist Promise Card */}
        <div className="rounded-2xl border border-hairline bg-white p-4 shadow-sm">
          <p className="font-mono-utility text-[11px] font-bold uppercase tracking-wider text-accent-deep">
            Urban Assist Promise
          </p>
          <ul className="mt-3 space-y-2.5">
            <li className="flex items-start gap-2 text-[12px] font-semibold text-ink">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-success-deep"
                aria-hidden="true"
              />
              <span>Vetted & DBS checked professionals</span>
            </li>
            <li className="flex items-start gap-2 text-[12px] font-semibold text-ink">
              <BadgePoundSterling
                className="mt-0.5 h-4 w-4 shrink-0 text-success-deep"
                aria-hidden="true"
              />
              <span>Transparent pricing with no hidden fees</span>
            </li>
            <li className="flex items-start gap-2 text-[12px] font-semibold text-ink">
              <CalendarCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-success-deep"
                aria-hidden="true"
              />
              <span>{CANCELLATION_POLICY}</span>
            </li>
          </ul>
        </div>
      </div>
    </aside>
  );
}
