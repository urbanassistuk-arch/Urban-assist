import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { ServiceImage, VideoLoop } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import { hasLoop } from '../../../../lib/media-manifest';
import { getCategoryBySlug } from '@/lib/catalog';
import { breadcrumbJsonLd } from '@/lib/seo';
import { SubcategoryIcon } from '@/components/subcategory-icon';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: { params: Promise<{ category: string }> }) {
  const params = await props.params;
  const cat = await getCategoryBySlug(params.category);
  return {
    title: cat?.name ?? 'Services',
    description: cat?.description,
    alternates: { canonical: `/services/${params.category}` },
  };
}

export default async function CategoryPage(props: { params: Promise<{ category: string }> }) {
  const params = await props.params;
  const taxonomyCategory = await getCategoryBySlug(params.category);

  if (!taxonomyCategory) {
    notFound();
  }

  const category = taxonomyCategory;

  const subcategories = taxonomyCategory?.subcategories ?? [];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: 'Home', path: '/' },
              { name: 'Services', path: '/services' },
              { name: category.name, path: `/services/${params.category}` },
            ]),
          ),
        }}
      />
      <div className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6">
        {/* A breadcrumb trail is a pointer-era affordance and duplicated the back
            link below it. It stays from sm up for orientation; mobile gets the
            single, thumb-sized back control iOS expects instead. */}
        <nav aria-label="Breadcrumb" className="mb-4 hidden sm:block">
          <ol className="flex items-center gap-2 text-xs font-medium text-muted">
            <li><Link href="/" className="inline-flex min-h-11 items-center py-1 transition hover:text-ink">Home</Link></li>
            <li className="flex items-center" aria-hidden="true">
              <ChevronRight className="h-3.5 w-3.5" />
            </li>
            <li><Link href="/services" className="inline-flex min-h-11 items-center py-1 transition hover:text-ink">Services</Link></li>
            <li className="flex items-center" aria-hidden="true">
              <ChevronRight className="h-3.5 w-3.5" />
            </li>
            <li>
              <span aria-current="page" className="font-bold text-ink">{category.name}</span>
            </li>
          </ol>
        </nav>

        {/* Negative margin keeps the 44pt hit area from visually indenting the row. */}
        <Link
          href="/services"
          className="tap -ml-2 inline-flex min-h-12 items-center gap-1.5 px-2 text-sm font-semibold text-muted transition hover:text-ink sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All services
        </Link>

          {/* Category hero: art band above the title on mobile, side column on lg —
              same rhythm as the subcategory hero, so the two pages read as one
              system. Video-ready: ServiceImage renders the designed fallback
              beneath a transparent <video>; drop
              `media/loops/<slug>-loop-poster.webp` (+ later the
              `<slug>-loop.mp4`) and it becomes a real loop. */}
          {/* `relative` so the single title block below can lift itself onto
              the banner at sm+ without being a second copy of the heading. */}
          <div className="relative mt-3 mb-6">
            <div className="w-full overflow-hidden rounded-2xl bg-bg">
              {/* Phones keep the 4:3 card in a 16:10 crop (a wide crop would
                  cut the worker out of frame); sm+ switches to the 21:9
                  environmental banner. Each breakpoint's image is display:none
                  on the other, so lazy-loading fetches only the visible one. */}
              <div className="relative aspect-[16/10] sm:aspect-[21/9] lg:aspect-auto lg:h-[360px]">
                <div className="absolute inset-0 sm:hidden">
                  <ServiceImage slug={category.slug} caption="" variant="card" priority stripeType="B" />
                </div>
                <div className="absolute inset-0 hidden sm:block">
                  <ServiceImage slug={category.slug} caption="" variant="banner" priority stripeType="B" />
                </div>
                {/* media-manifest gate: categories without a shipped loop
                    404'd on the poster on every view. */}
                {hasLoop(category.slug) && (
                  <VideoLoop
                    src={`/media/loops/${category.slug}-loop`}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                {/* sm+: soft white wash over the banner's quiet left third, so
                    the ink title laid over it stays AA on any wall tone. Wash
                    only — the title itself lives outside this crop. */}
                <div className="absolute inset-0 hidden bg-gradient-to-r from-white/90 via-white/45 to-transparent sm:block" />
              </div>
            </div>
            {/* ONE title block, moved rather than duplicated. Phones get it as a
                row below the art (a 16:10 crop leaves no room to overlay);
                sm+ lifts the same node onto the banner's washed left third.
                It used to be two blocks, one display:none per breakpoint —
                only ever one in the a11y tree, but two <h1>s in the DOM.
                Whatever replaces this must keep a heading at EVERY width: an
                earlier attempt aria-hidden'd the mobile row and left phones
                with no heading and no description at all. */}
            <div className="mt-4 flex min-w-0 items-center gap-4 sm:absolute sm:bottom-0 sm:left-0 sm:mt-0 sm:max-w-md sm:p-6 lg:p-8">
              <span className="h-14 w-14 shrink-0 sm:hidden">
                <Image src={`/images/services/${category.slug}.webp`} alt="" width={56} height={56} className="h-full w-full object-contain" />
              </span>
              <div className="min-w-0">
                <h1 className="text-title font-extrabold tracking-tight text-ink lg:text-display-xs">{category.name}</h1>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted sm:max-w-none sm:text-ink/75">
                  {category.description}
                </p>
              </div>
            </div>
          </div>

        {subcategories.length > 0 && (
          <section className="mb-12">
            <h2 id="browse-by-type" className="scroll-mt-24 text-title-xs font-extrabold text-ink mb-4">Browse by type</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {subcategories.map((sub) => {
                // Cheapest SKU in the group: the category tile above said
                // "From £X", so the next step must keep quoting a price.
                const fromPence = sub.services.length
                  ? Math.min(...sub.services.map((s) => s.minPricePence))
                  : null;
                return (
                  <Link
                    key={sub.id}
                    href={`/services/${params.category}/${sub.slug}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-hairline bg-white shadow-card transition duration-base hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-hero"
                  >
                    <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-surface-sunk">
                      <SubcategoryIcon
                        subSlug={sub.slug}
                        fallbackIcon={sub.icon}
                        imgClassName="h-full w-full object-cover"
                        iconClassName="h-9 w-9 text-accent-deep"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-body-sm font-extrabold leading-tight text-ink group-hover:text-accent-deep transition-colors">
                        {sub.name}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {sub.services.length} service{sub.services.length !== 1 ? 's' : ''}
                      </p>
                      {fromPence !== null && (
                        <p className="mt-1.5 font-mono-utility text-meta font-extrabold text-ink">
                          From {pence(fromPence)}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-hairline bg-white px-5 py-4 shadow-card">
          <p className="text-body-sm font-bold text-ink">Pick a type above to see prices.</p>
        </section>
      </div>
    </>
  );
}
