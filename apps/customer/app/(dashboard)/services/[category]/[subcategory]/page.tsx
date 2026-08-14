import { notFound } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import {
    getCategoryBySlug,
    getSubcategoryBySlug,
} from '@/lib/catalog';
import { Footer } from '@/components/footer';
import { SubcategoryClient } from './subcategory-client';
import { CANCELLATION_POLICY } from '@urban-assist/utils';

export const dynamic = 'force-dynamic';

export async function generateMetadata(
  props: {
    params: Promise<{ category: string; subcategory: string }>;
  }
) {
  const params = await props.params;
  const [sub, cat] = await Promise.all([
    getSubcategoryBySlug(params.category, params.subcategory),
    getCategoryBySlug(params.category),
  ]);
  return {
    title: sub ? `${sub.name} — ${cat?.name}` : 'Services',
    description: sub?.description,
    alternates: { canonical: `/services/${params.category}/${params.subcategory}` },
  };
}

async function fetchProviders(categorySlug: string) {
  try {
    const db = await getSupabaseServer();
    const { data: cat } = await db
      .from('service_categories')
      .select('id')
      .eq('slug', categorySlug)
      .single();
    if (!cat) return [];
    const { data } = await db
      .from('provider_services')
      .select(
        'id, title, price_pence, duration_mins, description, provider:profiles!inner(id, full_name, avatar_url, rating_avg, rating_count, kyc_status)'
      )
      .eq('category_id', cat.id)
      .eq('is_active', true)
      .eq('profiles.kyc_status', 'approved')
      .order('price_pence', { ascending: true })
      .limit(8);

    return (data ?? []).map((s: any) => ({
      ...s,
      provider: Array.isArray(s.provider) ? s.provider[0] : s.provider,
    }));
  } catch {
    return [];
  }
}

// Real per-category rating distribution for the UC-style histogram.
// Returns null when the category has no reviews yet, and the block hides.
// Service-role: RLS scopes `bookings` to their owners, which would blank the
// join for anonymous visitors. Only aggregate counts leave this function.
async function fetchRatings(categorySlug: string) {
  try {
    const db = createServiceRole();
    const { data: cat } = await db
      .from('service_categories')
      .select('id')
      .eq('slug', categorySlug)
      .single();
    if (!cat) return null;
    const { data } = await db
      .from('reviews')
      .select('rating, booking:bookings!inner(category_id)')
      .eq('bookings.category_id', cat.id);
    if (!data || data.length === 0) return null;
    const dist = [0, 0, 0, 0, 0]; // index 0 = 5 stars … index 4 = 1 star
    let sum = 0;
    for (const r of data) {
      const rating = Math.min(5, Math.max(1, r.rating));
      dist[5 - rating] += 1;
      sum += rating;
    }
    return { avg: sum / data.length, count: data.length, dist };
  } catch {
    return null;
  }
}

function getDefaultFaqs(subcategoryName: string) {
  return [
    {
      question: `How often should I book ${subcategoryName.toLowerCase()}?`,
      answer: `Frequency depends on your household size and routine. Many customers choose weekly or fortnightly recurring visits for maintenance, while others book one-off deep services as needed.`,
    },
    {
      question: `Do I need to provide equipment or materials?`,
      answer: `Our verified professionals bring standard tools and supplies. If you have specific preferred products or equipment, simply inform your provider prior to their arrival.`,
    },
    {
      question: `How is the service price calculated?`,
      answer: `Pricing is upfront and transparent based on the service selected, job duration, and property size. You will review the full cost before confirming your booking.`,
    },
    {
      question: `Can I reschedule or cancel my booking?`,
      answer: `Yes. ${CANCELLATION_POLICY} Cancel or reschedule from Bookings in your account.`,
    },
    {
      question: `What if I am not completely satisfied with the result?`,
      answer: `All services are backed by the Urban Assist Satisfaction Guarantee. If any detail falls short, let our customer care team know and we will arrange a complimentary fix.`,
    },
  ];
}

export default async function SubcategoryPage(
  props: {
    params: Promise<{ category: string; subcategory: string }>;
  }
) {
  const params = await props.params;
  const [category, subcategory] = await Promise.all([
    getCategoryBySlug(params.category),
    getSubcategoryBySlug(params.category, params.subcategory),
  ]);

  if (!subcategory || !category) {
    notFound();
  }

  const [providers, ratings] = await Promise.all([
    fetchProviders(params.category),
    fetchRatings(params.category),
  ]);
  const siblingSubcategories = category.subcategories.filter((s) => s.slug !== subcategory.slug);
  const faqs = getDefaultFaqs(subcategory.name);

  return (
    <>
      <SubcategoryClient
        category={{
          id: category.id,
          slug: category.slug,
          name: category.name,
          description: category.description,
          icon: category.icon,
          color: category.color,
        }}
        subcategory={subcategory}
        siblingSubcategories={siblingSubcategories}
        providers={providers}
        faqs={faqs}
        ratings={ratings}
      />
      <Footer />
    </>
  );
}
