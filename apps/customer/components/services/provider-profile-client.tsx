'use client';
import * as React from 'react';
import Link from 'next/link';
import { Star, ShieldCheck, CheckCircle2, ChevronRight } from 'lucide-react';
import { Card } from '@urban-assist/ui';
import { formatRating } from '@urban-assist/utils';
import { reviewAuthorName, reviewBody } from '../../lib/review-display';
import { personInitials } from '../../lib/customer-display';

interface ServiceItem {
  id: string;
  name: string;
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
    /** Admin-authored DBS validity window; null for providers with no check on file. */
    dbs_verified_until?: string | null;
  };
  services: ServiceItem[];
  reviews?: ReviewItem[];
}

const COVER_STRIPES =
  'repeating-linear-gradient(135deg, rgb(var(--brand) / 0.07) 0 10px, rgb(var(--brand) / 0.16) 10px 20px)';

function Stars({ rating, starClass }: { rating: number; starClass: string }) {
  return (
    // role="img" makes the aria-label legal here; without it the row was
    // announced as five nameless icons.
    <div role="img" aria-label={`${rating} out of 5`} className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          aria-hidden="true"
          className={`${starClass} ${s <= rating ? 'fill-amber text-amber' : 'text-input-border'}`}
        />
      ))}
    </div>
  );
}

export function ProviderProfileClient({ provider, services, reviews = [] }: ProviderProfileClientProps) {
  // Only what a provider record actually proves. kyc_status 'approved' means
  // identity and partner details were reviewed. Anything short of 'approved'
  // shows no verification claim at all: "Vetted" on an unreviewed named person
  // was the strongest overclaim here.
  const vetted = provider.kyc_status === 'approved';

  // DBS is now a separate, stronger claim with its own evidence, so it gets its
  // own line rather than being folded into "Vetted". dbs_verified_until is
  // written only by admin_set_provider_vetting on approve (20260922104500) — the
  // provider cannot set it, and an expired window silently stops the claim.
  // Providers approved before DBS was mandatory have it null and show nothing.
  const dbsChecked = Boolean(
    provider.dbs_verified_until &&
      provider.dbs_verified_until >= new Date().toISOString().slice(0, 10),
  );

  // A capability statement, not a menu. Anything tappable and priced next to a
  // named person reads as "book this pro", which is the one thing the product
  // does not do — the customer books a service and matching assigns the pro.
  const serviceList = services.length
    ? new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' }).format(
        services.map((service) => service.name),
      )
    : null;

  const ratingCount = provider.rating_count ?? 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Same breadcrumb pattern as /services/[category]: sm+ only, an
          ordered list with a current-page marker rather than a div of ">". */}
      <nav aria-label="Breadcrumb" className="hidden sm:block">
        <ol className="flex items-center gap-2 text-xs font-medium text-muted">
          <li><Link href="/" className="inline-flex min-h-11 items-center py-1 transition hover:text-ink">Home</Link></li>
          <li className="flex items-center" aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          <li><Link href="/browse" className="inline-flex min-h-11 items-center py-1 transition hover:text-ink">Browse</Link></li>
          <li className="flex items-center" aria-hidden="true">
            <ChevronRight className="h-3.5 w-3.5" />
          </li>
          <li>
            <span aria-current="page" className="font-bold text-ink">{provider.full_name}</span>
          </li>
        </ol>
      </nav>

      {/* ONE tree at every width: stacked on phones, 280px sidebar + content
          from lg. The old desktop/mobile pair both shipped in the DOM, so
          phones had no h1 (the only one sat inside `hidden lg:grid`). */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr] lg:items-start lg:gap-8">
        <aside className="space-y-5 lg:space-y-6">
          <Card className="overflow-hidden rounded-2xl border border-hairline bg-white p-0 shadow-card">
            {/* Cover band — photo-style slot; stripes stand in until cover art
                lands. Avatar overlaps the seam. */}
            <div className="h-14 w-full lg:h-20" style={{ background: COVER_STRIPES }} aria-hidden="true" />
            <div className="px-4 pb-4 lg:px-5 lg:pb-5">
              <div className="-mt-8 flex items-end gap-4 lg:flex-col lg:items-center lg:text-center">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-hairline shadow-sm ring-4 ring-white lg:h-28 lg:w-28">
                  {provider.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={provider.avatar_url} width={112} height={112} decoding="async" alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-sm font-bold text-ink lg:text-xl">
                      {personInitials(provider.full_name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 pb-1 lg:pb-0">
                  <h1 className="font-display text-lg font-bold text-ink lg:text-xl">{provider.full_name}</h1>
                  <div className="mt-1 flex items-center gap-1.5 text-xs lg:justify-center lg:text-sm">
                    <Star className="h-3.5 w-3.5 fill-amber text-amber lg:h-4 lg:w-4" aria-hidden="true" />
                    <span className="font-bold text-ink">{formatRating(Number(provider.rating_avg ?? 0))}</span>
                    <span className="text-muted">
                      ({ratingCount} {ratingCount === 1 ? 'review' : 'reviews'})
                    </span>
                  </div>
                </div>
              </div>

              {vetted && (
                <>
                  <hr className="my-4 border-hairline" />
                  <div className="space-y-2 text-left">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Verification</h2>
                    <div className="flex items-center gap-2 text-xs text-charcoal">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      <span>Identity reviewed</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-charcoal">
                      <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                      <span>Vetted</span>
                    </div>
                    {dbsChecked && (
                      <div className="flex items-center gap-2 text-xs text-charcoal">
                        <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
                        <span>DBS checked</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card className="space-y-2 rounded-2xl border border-hairline bg-white p-4 shadow-card lg:p-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">About me</h2>
            <p className="text-xs leading-relaxed text-muted">
              {vetted
                ? 'An Urban Assist professional whose identity and partner details have been reviewed before their first job. Booking prices are shown before you confirm.'
                : 'An Urban Assist professional. Booking prices are shown before you confirm.'}
            </p>
          </Card>
        </aside>

        <div className="space-y-5 lg:space-y-6">
          <Card className="space-y-3 rounded-2xl border border-hairline bg-white p-4 shadow-card lg:space-y-4 lg:p-5">
            <h2 className="border-b border-hairline pb-2 font-display text-sm font-bold uppercase tracking-wider text-ink lg:text-base">
              Services this pro covers
            </h2>
            <p className="text-xs text-muted">
              You book the service; we match an available vetted professional for your slot.
            </p>
            {serviceList && <p className="text-sm text-ink">Covers {serviceList}.</p>}
          </Card>

          <Card className="space-y-4 rounded-2xl border border-hairline bg-white p-4 shadow-card lg:p-5">
            <h2 className="border-b border-hairline pb-2 font-display text-sm font-bold uppercase tracking-wider text-ink lg:text-base">
              Reviews ({ratingCount})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">No reviews yet.</p>
            ) : (
              <ul className="space-y-4">
                {reviews.map((r) => (
                  <li key={r.id} className="space-y-1.5">
                    <Stars rating={r.rating} starClass="h-3.5 w-3.5" />
                    {r.comment ? (
                      <p className="text-sm italic leading-relaxed text-ink">&ldquo;{reviewBody(r.comment)}&rdquo;</p>
                    ) : null}
                    <p className="text-xs font-bold text-muted">— {reviewAuthorName(r.author?.full_name)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
