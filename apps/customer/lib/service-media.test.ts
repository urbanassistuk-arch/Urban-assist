import { describe, expect, it } from 'vitest';
import { hasServiceBanner, hasServiceCard, hasServiceIcon } from '@urban-assist/ui';

describe('service media manifest', () => {
  it('only advertises files that are shipped', () => {
    expect(hasServiceCard('pest-control')).toBe(true);
    expect(hasServiceIcon('pest-control')).toBe(true);
    // Banners shipped 2026-08-30 for all 14 categories.
    expect(hasServiceBanner('pest-control')).toBe(true);
    expect(hasServiceBanner('not-a-real-category')).toBe(false);
    expect(hasServiceCard('not-a-real-category')).toBe(false);
  });
});

