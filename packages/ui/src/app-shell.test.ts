import { describe, expect, it } from 'vitest';
import { shouldHideBottomNav } from './app-shell';

describe('shouldHideBottomNav', () => {
  it('returns false for null or undefined pathname', () => {
    expect(shouldHideBottomNav(null)).toBe(false);
  });

  it('keeps bottom tabs on standard pages', () => {
    expect(shouldHideBottomNav('/')).toBe(false);
    expect(shouldHideBottomNav('/schedule')).toBe(false);
    expect(shouldHideBottomNav('/earnings')).toBe(false);
    expect(shouldHideBottomNav('/services')).toBe(false);
    expect(shouldHideBottomNav('/account')).toBe(false);
    expect(shouldHideBottomNav('/jobs')).toBe(false);
  });

  it('hides bottom tabs on customer checkout wizard routes', () => {
    expect(shouldHideBottomNav('/book')).toBe(true);
    expect(shouldHideBottomNav('/book/step-1')).toBe(true);
    expect(shouldHideBottomNav('/book/success')).toBe(true);
  });

  it('hides bottom tabs on post-complete rating prompt', () => {
    expect(shouldHideBottomNav('/bookings/123/rate')).toBe(true);
    expect(shouldHideBottomNav('/bookings/abc-xyz/rate/')).toBe(true);
  });

  it('hides bottom tabs on provider active job execution routes', () => {
    expect(shouldHideBottomNav('/jobs/123')).toBe(true);
    expect(shouldHideBottomNav('/jobs/b0000000-0000-4000-8000-000000000001')).toBe(true);
    expect(shouldHideBottomNav('/jobs/4C6ED2EE/invoice')).toBe(true);
  });
});
