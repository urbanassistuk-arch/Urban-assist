// Chef on Demand flagship hero (wireframe S1, annotation 1): gold-bordered
// banner above the category grid — the only service with this treatment.
// Quote-based service, so the CTA sells a callback, never a price.
// Gold tokens are chef-only: #C9A227 / #FDF8EA / #8A6D12. CTA text is ink on
// gold — white on #C9A227 is ~2.4:1 and banned by the house contrast rule.
import Link from 'next/link';
import { ArrowRight, PhoneCall, Star } from 'lucide-react';
import { Reveal, ServiceImage } from '@urban-assist/ui';

export function ChefBanner() {
  return (
    <section className="bg-bg px-4 py-3 sm:bg-white sm:px-6 sm:py-8" aria-label="Chef on Demand premium service">
      <Reveal className="mx-auto max-w-page">
        <Link
          href="/services/chef-on-demand"
          className="group relative flex flex-col overflow-hidden rounded-2xl border-2 border-[#C9A227] bg-[#FDF8EA] shadow-card transition duration-base hover:-translate-y-0.5 hover:shadow-hero focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A227] focus-visible:ring-offset-2 sm:flex-row-reverse sm:items-stretch"
        >
          <div className="relative h-36 shrink-0 overflow-hidden border-b-2 border-[#C9A227]/40 sm:h-auto sm:w-2/5 sm:border-b-0 sm:border-l-2">
            <ServiceImage slug="chef-on-demand" caption="Chef cooking at a home party" stripeType="B" variant="card" />
          </div>
          <div className="flex-1 p-5 sm:p-7">
            <span className="inline-flex items-center gap-1 rounded bg-[#C9A227] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.04em] text-ink">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" /> Premium
            </span>
            <h2 className="mt-2.5 text-[22px] font-extrabold leading-tight tracking-tight text-ink sm:text-[30px]">
              Book a Chef for Your Party 🎉
            </h2>
            <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-[#8A6D12] sm:text-[14px]">
              Pro chefs cook &amp; serve at your home. Menu &amp; price fixed personally on call.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-[#C9A227] px-4 py-2 text-[13px] font-bold text-ink transition-transform duration-base ease-out-soft group-hover:translate-x-0.5">
                Request Callback — Free
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#8A6D12]">
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                No advance needed
              </span>
            </div>
          </div>
        </Link>
      </Reveal>
    </section>
  );
}
