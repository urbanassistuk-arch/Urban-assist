import type { MetadataRoute } from 'next';
import { getCatalogTree } from '@/lib/catalog';
import { customerAppUrl } from '@urban-assist/utils';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = customerAppUrl();

  const urls: MetadataRoute.Sitemap = [
    { url: `${base}/`, priority: 1 },
    { url: `${base}/services`, priority: 0.9 },
    { url: `${base}/about`, priority: 0.6 },
    { url: `${base}/help`, priority: 0.6 },
    { url: `${base}/browse`, priority: 0.8 },
    // Bespoke landing page, not a catalogue SKU: the getCatalogTree() walk
    // below will never emit it.
    { url: `${base}/services/chef-on-demand`, priority: 0.7 },
    { url: `${base}/privacy`, priority: 0.3 },
    { url: `${base}/terms`, priority: 0.3 },
    { url: `${base}/cookies`, priority: 0.3 },
    { url: `${base}/cookie-reference`, priority: 0.3 },
    { url: `${base}/refund`, priority: 0.3 },
    { url: `${base}/cancellation`, priority: 0.3 },
    { url: `${base}/shipping`, priority: 0.3 },
    { url: `${base}/disclaimer`, priority: 0.3 },
    { url: `${base}/accessibility`, priority: 0.3 },
    { url: `${base}/dpa`, priority: 0.3 },
    { url: `${base}/acceptable-use`, priority: 0.3 },
    { url: `${base}/security`, priority: 0.3 },
    { url: `${base}/responsible-disclosure`, priority: 0.3 },
    { url: `${base}/community`, priority: 0.3 },
  ];

  const tree = await getCatalogTree();
  for (const cat of tree) {
    urls.push({ url: `${base}/services/${cat.slug}`, priority: 0.8 });
    for (const sub of cat.subcategories) {
      urls.push({ url: `${base}/services/${cat.slug}/${sub.slug}`, priority: 0.7 });
      for (const svc of sub.services) {
        urls.push({
          url: `${base}/services/${cat.slug}/${sub.slug}/${svc.slug}`,
          priority: 0.6,
        });
      }
    }
  }

  return urls;
}
