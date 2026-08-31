import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock, CheckCircle2, XCircle, ShieldCheck, BadgePoundSterling, CalendarCheck } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { ServiceImage, VideoLoop } from '@urban-assist/ui';
import { hasLoop } from '../../../../../../lib/media-manifest';
import { getCategoryBySlug, getServiceBySlug } from '@/lib/catalog';
import { Footer } from '@/components/footer';
import { breadcrumbJsonLd } from '@/lib/seo';
import { SubcategoryIcon } from '@/components/subcategory-icon';
import { ServiceCard } from '@/components/services/service-card';
import { HowItWorks } from '@/components/how-it-works';

export const dynamic = 'force-dynamic';

export async function generateMetadata(
  props: { params: Promise<{ category: string; subcategory: string; service: string }> }
) {
  const params = await props.params;
  const service = await getServiceBySlug(params.category, params.subcategory, params.service);
  const canonical = `/services/${params.category}/${params.subcategory}/${params.service}`;
  return {
    title: service?.name ?? 'Service',
    description: service?.description,
    alternates: { canonical },
    openGraph: service
      ? { title: service.name, description: service.description, url: canonical }
      : undefined,
  };
}

export default async function ServiceDetailPage(
  props: {
    params: Promise<{ category: string; subcategory: string; service: string }>;
  }
) {
  const params = await props.params;
  const [category, service] = await Promise.all([
    getCategoryBySlug(params.category),
    getServiceBySlug(params.category, params.subcategory, params.service),
  ]);
  const subcategory = category?.subcategories.find((s) => s.slug === params.subcategory);

  if (!service || !category || !subcategory) notFound();

  const related = subcategory.services.filter((s) => s.slug !== service.slug).slice(0, 3);
  const catColor = category.color ?? '#004E72';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.name,
    description: service.description,
    provider: { '@type': 'Organization', name: 'Urban Assist' },
    areaServed: 'GB',
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'GBP',
      lowPrice: (service.minPricePence / 100).toFixed(2),
      highPrice: (service.maxPricePence / 100).toFixed(2),
    },
  };

  // One top-level array rather than a second <script>: JSON-LD allows it and
  // Google merges the nodes either way, so the Service and the breadcrumb trail
  // ship in the block that already exists.
  const graph = [
    jsonLd,
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/services' },
      { name: category.name, path: `/services/${params.category}` },
      { name: subcategory.name, path: `/services/${params.category}/${params.subcategory}` },
      {
        name: service.name,
        path: `/services/${params.category}/${params.subcategory}/${params.service}`,
      },
    ]),
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />
      <div className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6 lg:pb-16">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-muted mb-3 font-medium flex-wrap">
          <Link href="/" className="inline-block py-1 hover:text-ink transition">Home</Link>
          <span>{'>'}</span>
          <Link href="/services" className="inline-block py-1 hover:text-ink transition">Services</Link>
          <span>{'>'}</span>
          <Link href={`/services/${params.category}`} className="inline-block py-1 hover:text-ink transition">{category.name}</Link>
          <span>{'>'}</span>
          <Link href={`/services/${params.category}/${params.subcategory}`} className="inline-block py-1 hover:text-ink transition">{subcategory.name}</Link>
          <span>{'>'}</span>
          <span className="text-ink font-bold">{service.name}</span>
        </div>

        <Link
          href={`/services/${params.category}/${params.subcategory}`}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" /> {subcategory.name}
        </Link>

        <div className="mt-4 flex flex-col gap-8 lg:flex-row">
          {/* Main column */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl" style={{ background: `${catColor}14` }}>
                  <SubcategoryIcon
                    serviceSlug={service.slug}
                    subSlug={subcategory.slug}
                    fallbackIcon={service.icon ?? subcategory.icon}
                    imgClassName="h-full w-full rounded-[inherit] object-cover"
                    iconClassName="h-6 w-6"
                    iconStyle={{ color: catColor }}
                  />
                </span>
                <div>
                  <h1 className="text-[26px] font-extrabold leading-tight text-ink">{service.name}</h1>
                  <p className="mt-1 text-[14px] text-muted">{service.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px]">
                    <span className="flex items-center gap-1 text-muted">
                      <Clock className="h-3.5 w-3.5" /> ~{Math.round(service.durationMins / 60 * 10) / 10}h
                    </span>
                    <span className="font-extrabold text-ink">
                      {pence(service.minPricePence)} - {pence(service.maxPricePence)}
                    </span>
                    {service.isPopular && (
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-accent-deep-hover">Popular</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Hero media column: card-class art; video-ready — ServiceImage
                  renders the designed fallback beneath a transparent <video>;
                  drop `media/loops/<slug>-loop-poster.webp` (+ `<slug>-loop.mp4`)
                  and this slot becomes a real loop with zero code change. */}
              <div className="hidden w-full shrink-0 overflow-hidden rounded-2xl bg-bg lg:block lg:w-80">
                <div className="relative aspect-[4/3]">
                  <ServiceImage
                    slug={category.slug}
                    caption={`${category.name} service`}
                    variant="card"
                    priority
                    stripeType="B"
                  />
                  {hasLoop(category.slug) && (
                    <VideoLoop
                      src={`/media/loops/${category.slug}-loop`}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>

            {(service.inclusions?.length || service.exclusions?.length) ? (
              <section className="mt-8 grid gap-6 sm:grid-cols-2">
                {service.inclusions && service.inclusions.length > 0 ? (
                  <div>
                    <h2 className="text-[15px] font-extrabold text-ink">What&apos;s included</h2>
                    <ul className="mt-2 space-y-2">
                      {service.inclusions.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-[13px] text-ink">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {service.exclusions && service.exclusions.length > 0 ? (
                  <div>
                    <h2 className="text-[15px] font-extrabold text-ink">What&apos;s not included</h2>
                    <ul className="mt-2 space-y-2">
                      {service.exclusions.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-[13px] text-muted">
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* Related */}
            {related.length > 0 && (
              <section className="mt-10">
                <h2 className="text-[18px] font-extrabold text-ink">More {subcategory.name.toLowerCase()}</h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {related.map((s) => (
                    <ServiceCard key={s.id} service={s} categorySlug={category.slug} subcategorySlug={subcategory.slug} icon={subcategory.icon} />
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Booking sidebar (desktop) */}
          <aside className="hidden lg:block lg:w-80 lg:shrink-0">
            <div className="card-shadow rounded-2xl border border-hairline bg-white p-5 lg:sticky lg:top-20">
              <div className="text-[13px] text-muted">Typical price</div>
              <div className="text-[22px] font-extrabold text-ink">
                {pence(service.minPricePence)} - {pence(service.maxPricePence)}
              </div>
              <p className="mt-1 text-[12px] text-muted">Your price is confirmed before you book. We&apos;ll match a vetted professional for your time window.</p>
              <Link
                href={`/book/${service.id}`}
                className="mt-4 block rounded-xl bg-accent px-5 py-3 text-center text-[14px] font-bold text-on-accent transition hover:bg-accent-hover"
              >
                Book now
              </Link>

              {/* Trust badges — calm social proof, capped (no counters/FOMO). */}
              <ul className="mt-4 space-y-2 border-t border-hairline pt-4">
                <li className="flex items-center gap-2.5 text-[12px] font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  Identity-verified professionals
                </li>
                <li className="flex items-center gap-2.5 text-[12px] font-semibold text-ink">
                  <BadgePoundSterling className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  Fixed upfront price, no call-out fees
                </li>
                <li className="flex items-center gap-2.5 text-[12px] font-semibold text-ink">
                  <CalendarCheck className="h-4 w-4 shrink-0 text-amber-deep" aria-hidden="true" />
                  Free cancellation &amp; rescheduling
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <HowItWorks />

      <Footer />
    </>
  );
}
