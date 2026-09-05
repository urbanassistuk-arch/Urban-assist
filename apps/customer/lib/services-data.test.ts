import { describe, expect, it } from 'vitest';
import { SERVICE_CATEGORIES, getAllServicesFlat } from './services-data';

// services-data.ts is the SOURCE OF TRUTH for the catalogue: the header search
// reads this array directly, and scripts/seed-service-skus.mjs pushes it into
// service_skus. Drift against the DB is checked by that script's --check mode
// (the local test stack seeds one placeholder SKU, not the real catalogue, so it
// cannot be asserted here). What this suite pins is the shape the rest of the
// code assumes — the mistakes a hand-edited 146-entry taxonomy invites, each of
// which would be pushed to the DB without complaint.

const flat = getAllServicesFlat();

describe('service taxonomy', () => {
  it('is non-empty at every level', () => {
    expect(SERVICE_CATEGORIES.length).toBeGreaterThan(0);
    for (const category of SERVICE_CATEGORIES) {
      expect(category.subcategories.length, `${category.slug} has no subcategories`).toBeGreaterThan(0);
      for (const sub of category.subcategories) {
        expect(sub.services.length, `${category.slug}/${sub.slug} has no services`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps service slugs unique within a subcategory', () => {
    // The seed script upserts on (subcategory_id, slug); a duplicate silently
    // merges two different services into one DB row.
    const duplicates: string[] = [];
    for (const category of SERVICE_CATEGORIES) {
      for (const sub of category.subcategories) {
        const seen = new Set<string>();
        for (const service of sub.services) {
          if (seen.has(service.slug)) duplicates.push(`${category.slug}/${sub.slug}/${service.slug}`);
          seen.add(service.slug);
        }
      }
    }
    expect(duplicates).toEqual([]);
  });

  it('gives every service a unique URL path', () => {
    // /services/[category]/[subcategory]/[service] — a collision means two
    // search results resolve to the same page.
    const paths = flat.map((s) => `${s.categorySlug}/${s.subcategorySlug}/${s.slug}`);
    expect(paths.length).toBe(new Set(paths).size);
  });

  it('uses URL-safe slugs', () => {
    const bad = flat
      .flatMap((s) => [s.categorySlug, s.subcategorySlug, s.slug])
      .filter((slug) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug));
    expect([...new Set(bad)]).toEqual([]);
  });

  it('prices every service so checkout can charge it', () => {
    // The booking flow charges min_price_pence; a zero or inverted range would
    // ship a free or nonsensical booking.
    const bad = flat
      .filter((s) => !(s.minPricePence > 0) || !(s.maxPricePence >= s.minPricePence))
      .map((s) => `${s.slug} ${s.minPricePence}-${s.maxPricePence}`);
    expect(bad).toEqual([]);
  });

  it('gives every service a name and description to render', () => {
    const bad = flat.filter((s) => !s.name?.trim() || !s.description?.trim()).map((s) => s.slug);
    expect(bad).toEqual([]);
  });
});
