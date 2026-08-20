import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react';
import { getSupabaseServer } from '@urban-assist/db/server';
import { ServiceImage, VideoLoop, ListItemSkeleton } from '@urban-assist/ui';
import { hasLoop } from '../../../../lib/media-manifest';
import { Footer } from '@/components/footer';
import { ProviderList } from './provider-list';
import { Suspense } from 'react';
import { getCategoryBySlug } from '@/lib/catalog';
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
  const db = await getSupabaseServer();

  const taxonomyCategory = await getCategoryBySlug(params.category);

  if (!taxonomyCategory) {
    notFound();
  }

  const category = taxonomyCategory;

  const { data: services } = category.id
    ? await db
        .from('provider_services')
        .select(`id, title, price_pence, duration_mins, description, profiles!inner (id, full_name, avatar_url, rating_avg, rating_count, kyc_status)`)
        .eq('category_id', category.id)
        .eq('is_active', true)
        .eq('profiles.kyc_status', 'approved')
        .order('price_pence', { ascending: true })
    : { data: [] };

  const activeServices = (services ?? []).map((s: any) => ({
    ...s,
    profiles: Array.isArray(s.profiles) ? s.profiles[0] : s.profiles,
  })) as any[];

  const subcategories = taxonomyCategory?.subcategories ?? [];

  return (
    <>
      <main className="mx-auto max-w-page px-4 pb-28 pt-6 lg:px-6">
        {/* A breadcrumb trail is a pointer-era affordance and duplicated the back
            link below it. It stays from sm up for orientation; mobile gets the
            single, thumb-sized back control iOS expects instead. */}
        <nav aria-label="Breadcrumb" className="mb-4 hidden sm:block">
          <ol className="flex items-center gap-2 text-xs font-medium text-muted">
            <li><Link href="/" className="inline-block py-1 transition hover:text-ink">Home</Link></li>
            <li className="flex items-center" aria-hidden="true">
              <ChevronRight className="h-3.5 w-3.5" />
            </li>
            <li><Link href="/services" className="inline-block py-1 transition hover:text-ink">Services</Link></li>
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
          className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold text-muted transition hover:text-ink sm:min-h-0 sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All services
        </Link>

          {/* Category hero: art band above the title on mobile, side column on lg —
              same rhythm as the subcategory hero, so the two pages read as one
              system. Video-ready: ServiceImage renders the designed fallback
              beneath a transparent <video>; drop
              `media/loops/<slug>-loop-poster.webp` (+ later the
              `<slug>-loop.mp4`) and it becomes a real loop. */}
          <div className="mt-3 mb-8 flex flex-col gap-6 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="h-14 w-14 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/images/services/${category.slug}.webp`} alt="" className="h-full w-full object-contain" />
              </span>
              <div>
                <h1 className="text-[26px] font-extrabold text-ink lg:text-[32px] tracking-tight">{category.name}</h1>
                <p className="mt-1 text-[14px] text-muted leading-relaxed max-w-2xl">{category.description}</p>
              </div>
            </div>

            <div className="order-first w-full shrink-0 overflow-hidden rounded-2xl bg-bg lg:order-last lg:w-96">
              {/* 16:10 at both sizes: the card art behind this slot is 4:3, and a
                  wider crop would cut the worker and tools out of frame. */}
              <div className="relative aspect-[16/10]">
                <ServiceImage slug={category.slug} caption={`${category.name} services`} variant="card" priority stripeType="B" />
                {/* media-manifest gate: categories without a shipped loop
                    404'd on the poster on every view. */}
                {hasLoop(category.slug) && (
                  <VideoLoop
                    src={`/media/loops/${category.slug}-loop`}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

        {subcategories.length > 0 && (
          <section className="mb-12">
            <h2 id="browse-by-type" className="scroll-mt-24 text-[18px] font-extrabold text-ink mb-4">Browse by type</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {subcategories.map((sub) => {
                return (
                  <Link key={sub.id} href={`/services/${params.category}/${sub.slug}`} className="group flex flex-col items-center gap-3 rounded-2xl border border-input-border bg-white p-5 text-center shadow-sm transition hover:border-accent hover:shadow-md hover:-translate-y-0.5">
                    <span className="grid h-12 w-12 place-items-center rounded-xl transition-colors group-hover:bg-accent/10" style={{ background: `${taxonomyCategory?.color ?? '#004E72'}12` }}>
                      <SubcategoryIcon
                        subSlug={sub.slug}
                        fallbackIcon={sub.icon}
                        imgClassName="h-full w-full rounded-[inherit] object-cover"
                        iconClassName="h-5 w-5 transition-colors group-hover:text-accent"
                        iconStyle={{ color: taxonomyCategory?.color ?? '#004E72' }}
                      />
                    </span>
                    <div>
                      <p className="text-[13px] font-bold leading-tight text-ink group-hover:text-accent transition-colors">{sub.name}</p>
                      <p className="mt-0.5 text-xs text-muted">{sub.services.length} service{sub.services.length !== 1 ? 's' : ''}</p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-muted opacity-0 group-hover:opacity-100 group-hover:text-accent transition" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-[18px] font-extrabold text-ink mb-4">Available professionals</h2>
          <Suspense
            fallback={
              <div className="space-y-3" role="status" aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <ListItemSkeleton key={i} variant="list" />
                ))}
              </div>
            }
          >
            <ProviderList initialServices={activeServices} categorySlug={params.category} />
          </Suspense>
        </section>
      </main>
      <Footer />
    </>
  );
}