import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('./customer-revalidate', () => ({ revalidateCustomer: vi.fn(async () => ({ ok: true })) }));
vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));

const { CategoryInput, SkuInput, SubcategoryInput, reorderUpdates, slugify, sniffImageType } = await import(
  './admin-catalog'
);

describe('slugify', () => {
  it('produces URL-safe slugs the catalogue routes accept', () => {
    expect(slugify('  End-of-tenancy Cleaning! ')).toBe('end-of-tenancy-cleaning');
    expect(slugify('Déjà vu')).toBe('d-j-vu');
  });
});

describe('catalogue inputs', () => {
  it('requires a 6-digit hex colour on categories (consumers append alpha suffixes)', () => {
    expect(CategoryInput.safeParse({ name: 'Cleaning', color: '#004E72' }).success).toBe(true);
    expect(CategoryInput.safeParse({ name: 'Cleaning', color: 'rgb(1,2,3)' }).success).toBe(false);
    expect(CategoryInput.safeParse({ name: 'Cleaning', color: '#fff' }).success).toBe(false);
  });

  it('rejects inverted price ranges and non-positive durations on SKUs', () => {
    const base = { subcategory_id: '00000000-0000-4000-8000-000000000001', name: 'Tap repair' };
    expect(SkuInput.safeParse({ ...base, min_price_pence: 1000, max_price_pence: 2000 }).success).toBe(true);
    expect(SkuInput.safeParse({ ...base, min_price_pence: 3000, max_price_pence: 2000 }).success).toBe(false);
    expect(SkuInput.safeParse({ ...base, min_price_pence: 1, max_price_pence: 2, duration_mins: 0 }).success).toBe(false);
    expect(SkuInput.safeParse({ ...base, min_price_pence: 1, max_price_pence: 2, duration_mins: null }).success).toBe(true);
    expect(SkuInput.safeParse({ ...base, min_price_pence: 0, max_price_pence: 0 }).success).toBe(false);
  });

  it('rejects slugs with uppercase or spaces', () => {
    expect(SubcategoryInput.safeParse({ category_id: '00000000-0000-4000-8000-000000000001', name: 'x', slug: 'Bad Slug' }).success).toBe(false);
    expect(SubcategoryInput.safeParse({ category_id: '00000000-0000-4000-8000-000000000001', name: 'x', slug: 'good-slug' }).success).toBe(true);
  });
});

describe('reorderUpdates', () => {
  it('numbers from 1 in the given order and ignores duplicates', () => {
    expect(reorderUpdates(['b', 'a', 'b', 'c'])).toEqual([
      { id: 'b', sort_order: 1 },
      { id: 'a', sort_order: 2 },
      { id: 'c', sort_order: 3 },
    ]);
  });
});

describe('sniffImageType', () => {
  it('reads the real type from magic bytes, not the declared Content-Type', () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    expect(sniffImageType(webp)).toBe('image/webp');
    expect(sniffImageType(new TextEncoder().encode('<h1>not an image</h1>'))).toBeNull();
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
  });
});
