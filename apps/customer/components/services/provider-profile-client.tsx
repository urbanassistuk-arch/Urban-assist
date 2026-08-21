'use client';
import * as React from 'react';
import Link from 'next/link';
import { Star, ShieldCheck, CheckCircle2, Clock, Minus } from 'lucide-react';
import { pence, quote } from '@urban-assist/lib';
import { Button, Card } from '@urban-assist/ui';
import { useCart } from '../../components/cart-context';
import { StickyActionBar, StickyActionMeta } from '../sticky-action-bar';
import { reviewAuthorName, reviewBody } from '../../lib/review-display';
import { personInitials } from '../../lib/customer-display';

interface ServiceItem {
  id: string;
  // Customers book the platform service (SKU), never this provider directly —
  // matching/admin assigns the professional. Rows without a sku_id are legacy
  // listings and render without a booking action.
  sku_id: string | null;
  title: string;
  price_pence: number;
  duration_mins: number;
}

interface ReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  author: { full_name: string | null } | null;
}

interface ProviderProfileClientProps {
  provider: {
    id: string;
    full_name: string;
    avatar_url: string | null;
    rating_avg: number;
    rating_count: number;
    kyc_status: string;
    acceptance_rate?: number;
  };
  services: ServiceItem[];
  reviews?: ReviewItem[];
}

export function ProviderProfileClient({ provider, services, reviews = [] }: ProviderProfileClientProps) {
  const { cart, addToCart, removeFromCart } = useCart();

  const reviewsCard = (
    <Card className="border border-hairline bg-white p-5 rounded-2xl shadow-card space-y-4">
      <h3 className="font-display text-base font-bold text-ink uppercase tracking-wider border-b border-hairline pb-2">
        Reviews ({reviews.length})
      </h3>
      {reviews.length === 0 ? (
        <p className="text-sm text-muted">No reviews yet — be the first to book.</p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((r) => (
            <li key={r.id} className="space-y-1.5">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-3.5 w-3.5 ${s <= r.rating ? 'fill-amber text-amber' : 'text-input-border'}`}
                  />
                ))}
              </div>
              {r.comment ? (
                <p className="text-sm text-ink leading-relaxed italic">"{reviewBody(r.comment)}"</p>
              ) : null}
              <p className="text-xs text-muted font-bold">— {reviewAuthorName(r.author?.full_name)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="space-y-6">
      {/* DESKTOP BREADCRUMB */}
      <nav className="hidden lg:flex items-center gap-1.5 text-xs text-muted">
        <Link href="/" className="inline-block py-1 hover:text-ink">Home</Link>
        <span>&gt;</span>
        <Link href="/browse" className="inline-block py-1 hover:text-ink">Browse</Link>
        <span>&gt;</span>
        <span className="font-semibold text-ink">{provider.full_name}</span>
      </nav>

      {/* DESKTOP SPLIT VIEW */}
      <div className="hidden lg:grid grid-cols-[280px_1fr] gap-8 items-start">
        {/* Left Side: Stats and Bio */}
        <aside className="space-y-6">
          <Card className="border border-hairline bg-white p-0 rounded-2xl shadow-card text-center space-y-4 overflow-hidden">
            {/* Cover band — photo-style slot; stripes stand in until cover art
                lands. Avatar overlaps the seam. */}
            <div
              className="h-20 w-full"
              style={{ background: 'repeating-linear-gradient(135deg, rgb(var(--brand) / 0.07) 0 10px, rgb(var(--brand) / 0.16) 10px 20px)' }}
              aria-hidden="true"
            />
            <div className="px-5 pb-5 space-y-4 -mt-8">
            {/* Photo */}
            <div className="h-28 w-28 rounded-full overflow-hidden ring-4 ring-white bg-hairline mx-auto shadow-sm">
              {provider.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={provider.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : null}
            </div>

            <div>
              <h1 className="font-display text-xl font-bold text-ink">{provider.full_name}</h1>
              <div className="mt-2 flex items-center justify-center gap-1.5 text-sm">
                <Star className="h-4 w-4 fill-amber text-amber" />
                <span className="font-bold text-ink">{Number(provider.rating_avg ?? 0).toFixed(1)}</span>
                <span className="text-muted">({provider.rating_count ?? 0} Reviews)</span>
              </div>
            </div>

            <hr className="border-hairline" />

            <div className="text-left space-y-2">
              <h2 className="text-xs font-bold text-muted uppercase tracking-wider">Verification</h2>
              <div className="flex items-center gap-2 text-xs text-charcoal">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <span>Identity Verified</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-charcoal">
                <ShieldCheck className="h-4 w-4 text-success" />
                <span>Background Checked</span>
              </div>
            </div>
            </div>
          </Card>

          <Card className="border border-hairline bg-white p-5 rounded-2xl shadow-card space-y-2">
            <h2 className="text-xs font-bold text-muted uppercase tracking-wider">About me</h2>
            <p className="text-xs text-muted leading-relaxed">
              An Urban Assist professional whose identity and partner details have been reviewed before their first job. Booking prices are shown before you confirm.
            </p>
          </Card>
        </aside>

        {/* Right Side: Services & Reviews */}
        <div className="space-y-6">
          <Card className="border border-hairline bg-white p-5 rounded-2xl shadow-card space-y-4">
            <h3 className="font-display text-base font-bold text-ink uppercase tracking-wider border-b border-hairline pb-2">
              Available Services
            </h3>

            <ul className="divide-y divide-hairline">
              {services.map((s) => {
                const isAdded = cart?.id === (s.sku_id ?? s.id);
                return (
                  <li key={s.id} className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-sm text-ink">{s.title}</h3>
                      <p className="text-xs text-muted mt-1 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {s.duration_mins} mins duration
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="font-display text-base font-extrabold text-ink">
                        {pence(s.price_pence)}
                      </span>
                      {isAdded ? (
                        <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-1.5 text-accent-deep-hover font-bold text-sm">
                          <span>Added</span>
                          <button aria-label={`Remove ${s.title} from cart`} onClick={removeFromCart} className="tap rounded px-2 hover:bg-accent/10">
                            <Minus className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        </div>
                      ) : s.sku_id ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            addToCart({
                              id: s.sku_id!,
                              selectionType: 'service_sku',
                              title: s.title,
                              pricePence: s.price_pence,
                              durationMins: s.duration_mins,
                            })
                          }
                        >
                          ADD TO CART
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          {reviewsCard}
        </div>
      </div>

      {/* MOBILE STACKED VIEW */}
      <div className="lg:hidden space-y-5">
        {/* Header Profile card */}
        <Card className="border border-hairline bg-white rounded-2xl shadow-card overflow-hidden">
          <div
            className="h-14 w-full"
            style={{ background: 'repeating-linear-gradient(135deg, #EEF5F9 0 10px, #D6E7F0 10px 20px)' }}
            aria-hidden="true"
          />
          <div className="p-4 pt-0 flex items-end gap-4">
          <div className="h-16 w-16 rounded-full overflow-hidden ring-4 ring-white bg-hairline shrink-0 -mt-4 shadow-sm">
            {provider.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={provider.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full w-full place-items-center text-sm font-bold text-ink">
                {personInitials(provider.full_name)}
              </span>
            )}
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-ink">{provider.full_name}</h2>
            <div className="mt-1 flex items-center gap-1.5 text-xs">
              <Star className="h-3.5 w-3.5 fill-amber text-amber" />
              <span className="font-bold text-ink">{Number(provider.rating_avg ?? 0).toFixed(1)}</span>
              <span className="text-muted">({provider.rating_count ?? 0} Reviews)</span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-success-deep font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Background Checked & Verified</span>
            </div>
          </div>
          </div>
        </Card>

        {/* Bio */}
        <Card className="border border-hairline bg-white p-4 rounded-2xl shadow-card space-y-1">
          <h2 className="text-xs font-bold text-muted uppercase tracking-wider">About me</h2>
          <p className="text-xs text-muted leading-relaxed">
            An Urban Assist professional whose identity and partner details have been reviewed before their first job. Booking prices are shown before you confirm.
          </p>
        </Card>

        {/* Services */}
        <Card className="border border-hairline bg-white p-4 rounded-2xl shadow-card space-y-3">
          <h3 className="font-display text-sm font-bold text-ink uppercase tracking-wider border-b border-hairline pb-2">
            Services Offered
          </h3>
          <ul className="divide-y divide-hairline">
            {services.map((s) => {
              const isAdded = cart?.id === (s.sku_id ?? s.id);
              return (
                <li key={s.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-ink">{s.title}</h3>
                    <p className="text-xs text-muted mt-0.5">{s.duration_mins} mins duration</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display text-sm font-bold text-ink">
                      {pence(s.price_pence)}
                    </span>
                    {isAdded ? (
                      <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-2 py-1 text-accent-deep-hover font-bold text-sm">
                        <span>Added</span>
                        <button aria-label={`Remove ${s.title} from cart`} onClick={removeFromCart} className="tap px-2">
                          <Minus className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </div>
                    ) : s.sku_id ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          addToCart({
                            id: s.sku_id!,
                            selectionType: 'service_sku',
                            title: s.title,
                            pricePence: s.price_pence,
                            durationMins: s.duration_mins,
                          })
                        }
                      >
                        ADD +
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        {reviewsCard}
      </div>

      {cart && (
        <>
          {/* In-flow clearance so the cart bar never covers the reviews card. */}
          <div aria-hidden className="h-20 lg:hidden" />
          <StickyActionBar bottomClassName="above-tabbar">
            <StickyActionMeta label="1 item" value={pence(quote(cart.pricePence).total_pence)} />
            <Link
              href="/cart"
              className="min-h-12 rounded-xl bg-accent px-8 py-3 text-center text-[14px] font-bold text-on-accent transition hover:bg-accent-hover"
            >
              View cart
            </Link>
          </StickyActionBar>
        </>
      )}
    </div>
  );
}
