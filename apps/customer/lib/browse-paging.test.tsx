// @vitest-environment jsdom
import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BrowseClient } from '../components/services/browse-client';
import type { FlatService } from './catalog';

const CATEGORIES = [
  { id: 'cat-a', name: 'Cleaning', slug: 'cleaning' },
  { id: 'cat-b', name: 'Plumbing', slug: 'plumbing' },
];

// 60 SKUs — more than two pages, split across two categories so the filter
// reset can be exercised.
const SERVICES: FlatService[] = Array.from({ length: 60 }, (_, i) => {
  const cat = CATEGORIES[i % 2];
  return {
    id: `svc-${i}`,
    slug: `svc-${i}`,
    name: `Service ${i}`,
    description: 'Test SKU',
    minPricePence: 1000,
    maxPricePence: 2000,
    durationMins: 60,
    categorySlug: cat.slug,
    categoryName: cat.name,
    categoryId: cat.id,
    subcategorySlug: `sub-${i}`,
    subcategoryName: `Sub ${i}`,
  };
});

const cardCount = (container: HTMLElement) =>
  container.querySelectorAll('a[href^="/services/"]').length;

function renderBrowse() {
  return render(
    <BrowseClient services={SERVICES} categoryName={null} categories={CATEGORIES} query="" />,
  );
}

describe('/browse paging', () => {
  it('renders one page of cards, not the whole catalogue', () => {
    const { container } = renderBrowse();

    expect(cardCount(container)).toBe(24);
  });

  it('reveals the next page on Show more', () => {
    const { container } = renderBrowse();

    fireEvent.click(screen.getByRole('button', { name: /show 24 more/i }));

    expect(cardCount(container)).toBe(48);
  });

  // The one that matters: without the reset, clearing a filter after paging
  // deep drops the full list back into the DOM.
  it('collapses back to one page when a filter changes', () => {
    const { container } = renderBrowse();
    fireEvent.click(screen.getByRole('button', { name: /show 24 more/i }));
    expect(cardCount(container)).toBe(48);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Cleaning' }));

    expect(cardCount(container)).toBe(24);
  });
});
