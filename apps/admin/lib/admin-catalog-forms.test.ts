import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('./customer-revalidate', () => ({ revalidateCustomer: vi.fn(async () => ({ ok: true })) }));
vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));

const { categoryInputFromFormData, skuInputFromFormData, subcategoryInputFromFormData } =
  await import('./admin-catalog-forms');

const CATEGORY_ID = '00000000-0000-4000-8000-000000000001';
const SUBCATEGORY_ID = '00000000-0000-4000-8000-000000000002';

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe('catalogue form mappings', () => {
  it('maps category fields, pounds to pence, and checked visibility', () => {
    const data = form({
      name: ' Home cleaning ',
      slug: 'home-cleaning',
      description: 'A short description',
      icon: 'sparkles',
      color: '#004E72',
      min: '10.50',
      max: '120',
      sort_order: '4',
      is_customer_visible: 'off',
    });
    data.append('is_customer_visible', 'on');

    expect(categoryInputFromFormData(data)).toEqual({
      name: 'Home cleaning',
      slug: 'home-cleaning',
      description: 'A short description',
      icon: 'sparkles',
      color: '#004E72',
      min_price_pence: 1050,
      max_price_pence: 12000,
      sort_order: 4,
      is_customer_visible: true,
    });
  });

  it('maps a subcategory and leaves optional blank slugs unset', () => {
    expect(
      subcategoryInputFromFormData(
        form({
          category_id: CATEGORY_ID,
          name: 'Bathroom cleaning',
          slug: '',
          description: '',
          icon: '',
          sort_order: '2',
        }),
      ),
    ).toEqual({
      category_id: CATEGORY_ID,
      name: 'Bathroom cleaning',
      slug: undefined,
      description: '',
      icon: null,
      sort_order: 2,
    });
  });

  it('maps SKU copy lines, prices, duration, popular state, and order', () => {
    const data = form({
      subcategory_id: SUBCATEGORY_ID,
      name: 'Oven cleaning',
      slug: 'oven-cleaning',
      description: 'Inside and out',
      min: '45.00',
      max: '80.25',
      duration: '90',
      sort_order: '3',
      inclusions: 'Racks\n\nDoor',
      exclusions: 'Exterior windows',
      is_popular: 'off',
    });
    data.append('is_popular', 'on');

    expect(skuInputFromFormData(data)).toEqual({
      subcategory_id: SUBCATEGORY_ID,
      name: 'Oven cleaning',
      slug: 'oven-cleaning',
      description: 'Inside and out',
      min_price_pence: 4500,
      max_price_pence: 8025,
      duration_mins: 90,
      is_popular: true,
      sort_order: 3,
      inclusions: ['Racks', 'Door'],
      exclusions: ['Exterior windows'],
    });
  });
});
