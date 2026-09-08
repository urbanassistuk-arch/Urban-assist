// @vitest-environment jsdom
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { OfflineBanner } from '../components/offline-banner';

describe('OfflineBanner', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders role="status" when offline and hides when online event dispatched', () => {
    Object.defineProperty(navigator, 'onLine', {
      value: false,
      configurable: true,
      writable: true,
    });

    const { unmount } = render(<OfflineBanner />);
    const banner = screen.getByRole('status');
    expect(banner).toBeTruthy();
    expect(banner.textContent).toContain("You're offline — job updates will not save until you reconnect.");

    act(() => {
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        configurable: true,
        writable: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    expect(screen.queryByRole('status')).toBeNull();
    unmount();
  });
});
