import { describe, expect, it } from 'vitest';
import { breadcrumbJsonLd } from './seo';

describe('breadcrumbJsonLd', () => {
  it('numbers positions from 1 and makes every item absolute', () => {
    const json = breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/services' },
      { name: 'Cleaning', path: '/services/cleaning' },
    ]);

    expect(json['@type']).toBe('BreadcrumbList');
    expect(json.itemListElement.map((c) => c.position)).toEqual([1, 2, 3]);
    for (const crumb of json.itemListElement) {
      expect(crumb.item).toMatch(/^https?:\/\//);
    }
    expect(json.itemListElement[2].item).toMatch(/\/services\/cleaning$/);
  });
});
