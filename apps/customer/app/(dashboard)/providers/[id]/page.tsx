import { cache } from 'react';
import * as React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSupabaseServer } from '@urban-assist/db/server';
import { PUBLIC_PROVIDER_COLUMNS } from '@urban-assist/db';
import { ProviderProfileClient } from '../../../../components/services/provider-profile-client';
import { getAllServices } from '../../../../lib/catalog';

export const dynamic = 'force-dynamic';

// Single fetch shared by generateMetadata + page. React.cache dedupes
// within one request → no second DB round-trip.
const getProvider = cache(async (id: string) => {
  const db = await getSupabaseServer();
  const { data: provider } = await db
    .from('profiles')
    .select(PUBLIC_PROVIDER_COLUMNS)
    .eq('id', id)
    .eq('role', 'provider')
    .single();
  return provider;
});

export async function generateMetadata(props: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  try {
    const params = await props.params;
    const provider = await getProvider(params.id);
    if (!provider?.full_name) {
      return { title: 'Provider not found', robots: { index: false } };
    }
    return {
      title: provider.full_name,
      description: 'Verified home-services professional on Urban Assist',
      robots: { index: false },
    };
  } catch {
    return { title: 'Provider not found', robots: { index: false } };
  }
}

export default async function ProviderPublicProfilePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const provider = await getProvider(params.id);

  if (!provider) {
    notFound();
  }

  const db = await getSupabaseServer();

  // Fetch provider's active services
  const { data: providerServices } = await db
    .from('provider_services')
    .select('sku_id')
    .eq('provider_id', params.id)
    .eq('is_active', true);

  const providerSkuIds = new Set(
    (providerServices ?? []).flatMap((service) => (service.sku_id ? [service.sku_id] : [])),
  );
  const services = (await getAllServices()).filter((service) => providerSkuIds.has(service.id));

  // Fetch customer reviews for this provider (reviews.target_id, public read)
  const { data: reviews } = await db
    .from('reviews')
    .select('id, rating, comment, author:profiles!reviews_author_id_fkey(full_name)')
    .eq('target_id', params.id)
    .eq('direction', 'customer_to_provider')
    .order('created_at', { ascending: false })
    .limit(10);

  return (
    <div className="py-2">
      <ProviderProfileClient
        provider={provider as any}
        services={services}
        reviews={(reviews ?? []) as any}
      />
    </div>
  );
}
