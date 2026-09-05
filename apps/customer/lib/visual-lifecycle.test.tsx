// @vitest-environment jsdom
import * as React from 'react';
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const globeMocks = vi.hoisted(() => ({
  createGlobe: vi.fn(),
}));

vi.mock('cobe', () => ({
  default: globeMocks.createGlobe,
}));

import { ProviderGlobe as Globe } from '../components/provider-globe';
import { SubcategoryIcon } from '../components/subcategory-icon';

describe('subcategory art lifecycle', () => {
  it('renders shipped art on the initial render without a client probe', () => {
    const { container } = render(<SubcategoryIcon subSlug="home-cleaning" fallbackIcon="broom" />);

    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      '/images/services/subs/home-cleaning.webp',
    );
  });

  it('renders the line-icon fallback immediately when art is not shipped', () => {
    const { container } = render(
      <SubcategoryIcon subSlug="synthetic-unshipped-slug" fallbackIcon="broom" />,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeTruthy();
  });
});

describe('globe WebGL lifecycle', () => {
  beforeEach(() => {
    globeMocks.createGlobe.mockReset();
    globeMocks.createGlobe.mockImplementation((canvas: HTMLCanvasElement) => ({
      update: vi.fn(),
      destroy: () => {
        canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
      },
    }));

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  it('uses a fresh canvas after Strict Mode cleanup and context loss', async () => {
    const { container } = render(
      <React.StrictMode>
        <Globe />
      </React.StrictMode>,
    );

    await waitFor(() => expect(globeMocks.createGlobe).toHaveBeenCalledTimes(2));

    const firstCanvas = globeMocks.createGlobe.mock.calls[0]?.[0];
    const secondCanvas = globeMocks.createGlobe.mock.calls[1]?.[0];
    expect(firstCanvas).not.toBe(secondCanvas);
    expect(container.querySelector('canvas')).toBe(secondCanvas);

    secondCanvas?.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));

    await waitFor(() => expect(globeMocks.createGlobe).toHaveBeenCalledTimes(3));
    const recoveredCanvas = globeMocks.createGlobe.mock.calls[2]?.[0];
    expect(recoveredCanvas).not.toBe(secondCanvas);
    expect(container.querySelector('canvas')).toBe(recoveredCanvas);
  });
});
