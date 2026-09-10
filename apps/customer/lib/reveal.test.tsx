// @vitest-environment jsdom
import * as React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Reveal } from '@urban-assist/ui';

// Gate for the Lighthouse a11y flake (categories:accessibility minScore 1):
// the 3s failsafe used to replay the entrance *transition*, so a fast page
// load sampled below-fold rail cards mid-flight (partial opacity paints
// #51646E as ~#818e96 → 3.36:1). The failsafe must paint instantly —
// Lighthouse only ever samples opacity 0 (invisible, skipped) or 1
// (6.18:1, compliant) — while genuine scroll reveals keep animating.
const win = window as unknown as {
  IntersectionObserver: typeof IntersectionObserver | undefined;
};
const realIO = win.IntersectionObserver;
const realRect = Element.prototype.getBoundingClientRect;

function stubBelowFold() {
  Element.prototype.getBoundingClientRect = function () {
    return {
      top: 2000, bottom: 2100, left: 0, right: 100,
      width: 100, height: 100, x: 0, y: 2000, toJSON: () => ({}),
    } as DOMRect;
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  win.IntersectionObserver = realIO;
  Element.prototype.getBoundingClientRect = realRect;
  vi.restoreAllMocks();
});

describe('Reveal failsafe', () => {
  it('paints instantly with no transition when the observer never fires', async () => {
    stubBelowFold();
    class NeverFires {
      observe() {}
      disconnect() {}
    }
    win.IntersectionObserver =
      NeverFires as unknown as typeof IntersectionObserver;
    render(<Reveal index={6}>caption</Reveal>);
    const el = screen.getByText('caption');
    // Hidden first frame, already without transition classes.
    expect(el.className).toContain('opacity-0');
    expect(el.className).not.toContain('transition-[');

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });

    // Failsafe: fully visible, still no transition, no stagger delay —
    // a deterministic paint, never a mid-flight sample.
    expect(el.className).toContain('opacity-100');
    expect(el.className).not.toContain('transition-[');
    expect(el.style.transitionDelay).toBe('');
  });

  it('still animates genuine intersection reveals', async () => {
    stubBelowFold();
    let callback: (entries: Array<{ isIntersecting: boolean }>) => void = () => {};
    class ManualIO {
      constructor(fn: typeof callback) {
        callback = fn;
      }
      observe() {}
      disconnect() {}
    }
    win.IntersectionObserver =
      ManualIO as unknown as typeof IntersectionObserver;
    render(<Reveal index={2}>caption</Reveal>);
    const el = screen.getByText('caption');
    expect(el.className).toContain('opacity-0');

    await act(async () => {
      callback([{ isIntersecting: true }]);
    });

    expect(el.className).toContain('opacity-100');
    expect(el.className).toContain('transition-[');
    expect(el.style.transitionDelay).toBe('120ms');
  });
});
