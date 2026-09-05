// Pure helpers behind the booking funnel fixes (UX audit 2026-09-05):
//   UA-01/UA-07  showsGlobalCta — the global bar renders nowhere now that every
//                discovery surface owns its bottom slot or has no price.
//   UA-40        penceCompact  — catalogue money drops ".00" for whole pounds.
//   UA-39/§3     formatDuration — one duration format for the whole product.
import { describe, expect, it } from 'vitest';
import { formatDuration, pence, penceCompact } from '@urban-assist/utils';
import { showsGlobalCta } from '../lib/global-mobile-cta';

describe('showsGlobalCta (UA-01 / UA-07)', () => {
  it('is false on the service detail page — StickyBookBar owns that slot', () => {
    expect(showsGlobalCta('/services/cleaning/home-cleaning/regular-house-cleaning')).toBe(false);
  });

  it('is false on browse, the catalogue root and category pages — no price to show', () => {
    expect(showsGlobalCta('/browse')).toBe(false);
    expect(showsGlobalCta('/browse?category=cleaning')).toBe(false);
    expect(showsGlobalCta('/services')).toBe(false);
    expect(showsGlobalCta('/services/cleaning')).toBe(false);
  });

  it('is false on the SKU list — MobileBookingSummary owns that slot', () => {
    expect(showsGlobalCta('/services/cleaning/home-cleaning')).toBe(false);
  });

  it('is false on every task surface and on null', () => {
    for (const p of ['/', '/cart', '/book/abc', '/bookings', '/account', '/messages', '/login']) {
      expect(showsGlobalCta(p)).toBe(false);
    }
    expect(showsGlobalCta(null)).toBe(false);
  });
});

describe('penceCompact (UA-40)', () => {
  it('drops the pence for whole pounds', () => {
    expect(penceCompact(1000)).toBe('£10');
    expect(penceCompact(4500)).toBe('£45');
    expect(penceCompact(0)).toBe('£0');
  });

  it('keeps the pence when they are not zero', () => {
    expect(penceCompact(1250)).toBe('£12.50');
    expect(penceCompact(4599)).toBe('£45.99');
    expect(penceCompact(5)).toBe('£0.05');
  });

  it('agrees with pence() on the number itself — only the shape differs', () => {
    for (const n of [1000, 1250, 4500, 4599]) {
      expect(Number(penceCompact(n).replace('£', ''))).toBe(Number(pence(n).replace('£', '')));
    }
  });

  it('formats thousands the same way pence() does', () => {
    expect(penceCompact(120000)).toBe('£1,200');
    expect(penceCompact(120050)).toBe('£1,200.50');
  });
});

describe('formatDuration (§3 shared duration formatter)', () => {
  it('uses minutes under an hour', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(59)).toBe('59 min');
  });

  it('uses bare hours on the hour', () => {
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(180)).toBe('3 h');
  });

  it('appends zero-padded minutes past the hour', () => {
    expect(formatDuration(90)).toBe('1 h 30');
    expect(formatDuration(65)).toBe('1 h 05');
    expect(formatDuration(150)).toBe('2 h 30');
  });

  it('never prints a negative, fractional or NaN duration', () => {
    expect(formatDuration(-10)).toBe('0 min');
    expect(formatDuration(89.6)).toBe('1 h 30');
    expect(formatDuration(Number.NaN)).toBe('0 min');
  });
});
