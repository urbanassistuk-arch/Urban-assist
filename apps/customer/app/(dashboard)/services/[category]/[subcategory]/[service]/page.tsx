import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ChevronRight, Clock, CheckCircle2, XCircle, ShieldCheck, BadgePoundSterling, CalendarCheck } from 'lucide-react';
import { CANCELLATION_POLICY, formatDuration, penceCompact } from '@urban-assist/utils';
import { ServiceImage, VideoLoop } from '@urban-assist/ui';
import { hasLoop } from '../../../../../../lib/media-manifest';
import { getCategoryBySlug, getServiceBySlug } from '@/lib/catalog';
import { breadcrumbJsonLd } from '@/lib/seo';
import { SubcategoryIcon } from '@/components/subcategory-icon';
import { ServiceCard } from '@/components/services/service-card';
import { HowItWorks } from '@/components/how-it-works';
import { StickyBookBar } from '@/components/sticky-book-bar';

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
    // One price, not a range: checkout charges min_price_pence, so the
    // structured data says the same number the page and the sticky bar do.
    offers: {
      '@type': 'Offer',
      priceCurrency: 'GBP',
      price: (service.minPricePence / 100).toFixed(2),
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
      <div className="mx-auto max-w-page px-4 pb-32 pt-6 lg:px-6 lg:pb-16">
        {/* Breadcrumb — same pattern as the category page: a nav landmark,
            an ordered list, drawn separators (a literal ">" is read aloud as
            "greater than"). Hidden below sm where the back link carries it.
            "Home cleaning > Home Cleaning": when the subcategory repeats the
            category name, the crumb is skipped rather than shown twice. */}
        <nav aria-label="Breadcrumb" className="mb-4 hidden sm:block">
          <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
            {[
              { href: '/', label: 'Home' },
              { href: '/services', label: 'Services' },
              { href: `/services/${params.category}`, label: category.name },
              ...(subcategory.name.trim().toLowerCase() === category.name.trim().toLowerCase()
                ? []
                : [{ href: `/services/${params.category}/${params.subcategory}`, label: subcategory.name }]),
            ].map((crumb) => (
              <li key={crumb.href} className="flex items-center gap-2">
                <Link href={crumb.href} className="inline-flex min-h-11 items-center py-1 transition hover:text-ink">
                  {crumb.label}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </li>
            ))}
            <li>
              <span aria-current="page" className="font-bold text-ink">{service.name}</span>
            </li>
          </ol>
        </nav>

        {/* Negative margin keeps the 48px hit area from visually indenting the row. */}
        <Link
          href={`/services/${params.category}/${params.subcategory}`}
          className="tap -ml-2 inline-flex items-center gap-1 px-2 text-body-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {subcategory.name}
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
                  <h1 className="text-title font-extrabold leading-tight text-ink">{service.name}</h1>
                  <p className="mt-1 text-sm text-muted">{service.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-body-sm">
                    <span className="flex items-center gap-1 text-muted">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {formatDuration(service.durationMins)}
                    </span>
                    <span className="font-mono-utility font-extrabold tabular-nums text-ink">
                      {penceCompact(service.minPricePence)}
                    </span>
                    {service.isPopular && (
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 text-caption font-extrabold uppercase tracking-wide text-accent-deep-hover">Popular</span>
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
                    caption=""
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
                    <h2 className="text-body font-extrabold text-ink">What&apos;s included</h2>
                    <ul className="mt-2 space-y-2">
                      {service.inclusions.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-body-sm text-ink">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {service.exclusions && service.exclusions.length > 0 ? (
                  <div>
                    <h2 className="text-body font-extrabold text-ink">What&apos;s not included</h2>
                    <ul className="mt-2 space-y-2">
                      {service.exclusions.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-body-sm text-muted">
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
                <h2 className="text-title-xs font-extrabold text-ink">More {subcategory.name.toLowerCase()}</h2>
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
              <div className="text-body-sm text-muted">Price</div>
              <div className="font-mono-utility text-title-sm font-extrabold tabular-nums text-ink">
                {penceCompact(service.minPricePence)}
              </div>
              <p className="mt-1 text-meta text-muted">This is the price you pay at checkout. We&apos;ll match a vetted professional for your time window.</p>
              <Link
                href={`/book/${service.id}`}
                className="mt-4 block rounded-xl bg-accent px-5 py-3 text-center text-sm font-bold text-on-accent transition hover:bg-accent-hover"
              >
                Book now
              </Link>

              {/* Trust badges — calm social proof, capped (no counters/FOMO). */}
              <ul className="mt-4 space-y-2 border-t border-hairline pt-4">
                <li className="flex items-center gap-2.5 text-meta font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  Identity-verified professionals
                </li>
                <li className="flex items-center gap-2.5 text-meta font-semibold text-ink">
                  <BadgePoundSterling className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  Fixed price — what you see is what you pay
                </li>
                {/* The policy constant, not a paraphrase: "free cancellation &
                    rescheduling" over-claimed what CANCELLATION_POLICY grants. */}
                <li className="flex items-start gap-2.5 text-meta font-semibold text-ink">
                  <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-deep" aria-hidden="true" />
                  <span>{CANCELLATION_POLICY}</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      <HowItWorks />

      {/* Mobile route into the funnel. The desktop aside above is hidden below
          lg, and the global bar used to fill this slot with a "Book now" that
          landed on the browse grid (UA-01). Tabs are present on /services/*, so
          the bar sits above them and lets the tab bar own the safe-area inset. */}
      <StickyBookBar
        pricePence={service.minPricePence}
        href={`/book/${service.id}`}
        bottomClassName="above-tabbar"
        safeArea={false}
      />

    </>
  );
}
