// @vitest-environment jsdom
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CartProvider, useCart } from '../components/cart-context';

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
  const { cart, addToCart } = useCart();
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
          })
        }
      >
        Add
      </button>
      <output>{cart?.pricePence ?? 'empty'}</output>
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

    await waitFor(() => expect(screen.getByText('3000')).toBeTruthy());
    expect(JSON.parse(localStorage.getItem('ua_cart_v4') ?? '{}').pricePence).toBe(3000);
  });
});
