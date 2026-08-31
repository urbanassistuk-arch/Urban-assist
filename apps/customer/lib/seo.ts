/**
 * BreadcrumbList JSON-LD for the /services tiers.
 *
 * The three service pages already render a visible breadcrumb trail. Google
 * only replaces the URL line in a SERP result with that trail when the same
 * hierarchy is also declared as structured data, so the visible markup alone
 * earns nothing.
 *
 * `item` has to be absolute. Next resolves the relative paths we pass to
 * `alternates.canonical` against `metadataBase`, but it does not touch a raw
 * JSON-LD blob -- a relative `item` is silently dropped from the graph.
 */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: `${base}${crumb.path}`,
    })),
  };
}
