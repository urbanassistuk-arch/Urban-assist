import type { HomepageService } from './homepage-data';

/**
 * Deep-link to the SKU when the row carries its slugs; the category page is
 * the fallback for rows that only know their category (older fallbacks).
 *
 * Lives here rather than in homepage-data.ts because the trending rail is a
 * client component and homepage-data.ts pulls in `@urban-assist/db/server`.
 * The `import type` above is erased at compile time, so this module stays
 * client-safe.
 */
export function serviceHref(s: HomepageService) {
  return s.subcategorySlug && s.slug
    ? `/services/${s.categorySlug}/${s.subcategorySlug}/${s.slug}`
    : `/services/${s.categorySlug}`;
}
