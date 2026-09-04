// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CartProvider, cartSubtotalPence, useCart } from '../components/cart-context';

const h = vi.hoisted(() => ({
  single: vi.fn(),
}));

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ single: h.single }),
      }),
    }),
  }),
}));

function CartProbe() {
  const { cart, addons, addToCart, addAddon } = useCart();
  return (
    <>
      <button
        onClick={() =>
          addToCart({
            id: 'service-1',
            title: 'Deep clean',
            pricePence: 1500,
            durationMins: 60,
            providerName: 'Alex',
            providerAvatar: null,
            categoryId: 'cat-clean',
          })
        }
      >
        Add
      </button>
      <button
        onClick={() =>
          addAddon({ id: 'service-2', title: 'Oven clean', pricePence: 900, durationMins: 30, categoryId: 'cat-clean' })
        }
      >
        Add oven
      </button>
      <button
        onClick={() =>
          addAddon({ id: 'service-3', title: 'Lawn mow', pricePence: 900, durationMins: 30, categoryId: 'cat-garden' })
        }
      >
        Add lawn
      </button>
      <output data-testid="price">{cart?.pricePence ?? 'empty'}</output>
      <output data-testid="addons">{addons.map((a) => a.id).join(',') || 'none'}</output>
      <output data-testid="subtotal">{cartSubtotalPence(cart, addons)}</output>
    </>
  );
}

describe('CartProvider pricing', () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    });
    h.single.mockReset();
  });

  it('stores the canonical SKU price instead of the provider price snapshot', async () => {
    h.single.mockResolvedValue({
      data: {
        min_price_pence: 3000,
      },
    });

    render(
      <CartProvider>
        <CartProbe />
      </CartProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(screen.getByTestId('price').textContent).toBe('3000'));
    expect(JSON.parse(localStorage.getItem('ua_cart_v5') ?? '{}').cart.pricePence).toBe(3000);
  });

  it('accepts same-category add-ons, rejects other categories, and sums the subtotal', async () => {
    h.single.mockResolvedValue({ data: { min_price_pence: 3000 } });

    render(
      <CartProvider>
        <CartProbe />
      </CartProvider>,
    );
    // No primary yet: add-on is refused.
    fireEvent.click(screen.getByRole('button', { name: 'Add oven' }));
    expect(screen.getByTestId('addons').textContent).toBe('none');

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.getByTestId('price').textContent).toBe('3000'));

    fireEvent.click(screen.getByRole('button', { name: 'Add oven' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add lawn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add oven' })); // duplicate ignored

    expect(screen.getByTestId('addons').textContent).toBe('service-2');
    expect(screen.getByTestId('subtotal').textContent).toBe('3900');
    expect(JSON.parse(localStorage.getItem('ua_cart_v5') ?? '{}').addons).toHaveLength(1);
  });
});
