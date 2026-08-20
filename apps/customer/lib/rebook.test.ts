import { describe, it, expect } from 'vitest';
import { mapRebookRows } from './rebook';

const row = (id: string, title = `Service ${id}`) => ({
  provider_service_id: id,
  provider_services: {
    id,
    title,
    price_pence: 3000,
    categories: { slug: 'cleaning', name: 'Home cleaning', icon: 'sparkles' },
  },
});

describe('mapRebookRows', () => {
  it('keeps one card per service, newest first', () => {
    // Same service booked twice, most recent row first — one card, not two.
    const out = mapRebookRows([row('a'), row('b'), row('a')]);
    expect(out.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('caps at 6 so the rail never runs long', () => {
    const out = mapRebookRows(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => row(id)));
    expect(out).toHaveLength(6);
  });

  it('drops rows whose service is missing (inner join gone, deleted, inactive)', () => {
    const out = mapRebookRows([{ provider_services: null }, row('a')]);
    expect(out.map((s) => s.id)).toEqual(['a']);
  });

  it('unwraps array-shaped joins and survives a missing category', () => {
    const out = mapRebookRows([
      { provider_services: [{ id: 'z', title: 'Deep clean', price_pence: 8000 }] },
    ]);
    expect(out[0]).toMatchObject({ id: 'z', pricePence: 8000, categorySlug: '', icon: 'wrench' });
  });
});
