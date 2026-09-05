import { describe, expect, it } from 'vitest';
import { hasServiceBanner, hasServiceCard, hasServiceIcon } from '@urban-assist/ui';
import { SERVICE_CATEGORIES } from './services-data';

describe('service media manifest', () => {
  it('only advertises files that are shipped', () => {
    expect(hasServiceCard('pest-control')).toBe(true);
    expect(hasServiceIcon('pest-control')).toBe(true);
    // Banners shipped 2026-08-30 for all 14 categories.
    expect(hasServiceBanner('pest-control')).toBe(true);
    expect(hasServiceBanner('not-a-real-category')).toBe(false);
    expect(hasServiceCard('not-a-real-category')).toBe(false);
  });

  // A3: every category has card art — the text-tile fallback stays for future
  // categories only.
  it('covers every SERVICE_CATEGORIES slug with card art', () => {
    const missing = SERVICE_CATEGORIES.map((c) => c.slug).filter((s) => !hasServiceCard(s));
    expect(missing).toEqual([]);
  });
});

