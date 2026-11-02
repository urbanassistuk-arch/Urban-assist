// @vitest-environment jsdom
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { OfflineBanner } from '../components/offline-banner';
import { connectivityManager } from './connectivity';
import { outbox, type OutboxMeta } from './outbox';

describe('OfflineBanner', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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
    expect(banner.textContent).toContain("You're offline — job updates will be sent when you reconnect.");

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

  it('renders weak connection banner with badge when state is weak', () => {
    act(() => {
      connectivityManager.setSnapshot({
        state: 'weak',
        rttMs: 1400,
        navigatorOnline: true,
        capacitorConnected: true,
      });
    });

    const { unmount } = render(<OfflineBanner />);
    const banner = screen.getByRole('status');
    expect(banner).toBeTruthy();
    expect(banner.getAttribute('aria-label')).toBe('Weak connection');
    expect(banner.textContent).toContain('Weak connection — actions may take longer to sync.');
    expect(banner.textContent).toContain('Weak');
    expect(banner.className).toContain('bg-amber/10');
    expect(banner.className).toContain('text-amber-deeper');
    unmount();
  });

  it('renders weak connection banner with queued updates count and RTT', async () => {
    vi.spyOn(outbox, 'list').mockResolvedValue([
      { id: '1', booking_id: 'b1', kind: 'status', status: 'arrived', created_at: '', occurred_at: '' },
      { id: '2', booking_id: 'b1', kind: 'status', status: 'in_progress', created_at: '', occurred_at: '' },
    ] as unknown as OutboxMeta[]);
    vi.spyOn(outbox, 'listDead').mockResolvedValue([]);

    act(() => {
      connectivityManager.setSnapshot({
        state: 'weak',
        rttMs: 1250,
        navigatorOnline: true,
        capacitorConnected: true,
      });
    });

    const { unmount } = render(<OfflineBanner />);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const banner = screen.getByRole('status');
    expect(banner.textContent).toContain('Weak connection (1250ms) — 2 job updates queued and syncing.');
    unmount();
  });

  it('renders offline banner with queued count when items are waiting', async () => {
    vi.spyOn(outbox, 'list').mockResolvedValue([
      { id: '1', booking_id: 'b1', kind: 'status', status: 'arrived', created_at: '', occurred_at: '' },
    ] as unknown as OutboxMeta[]);
    vi.spyOn(outbox, 'listDead').mockResolvedValue([]);

    act(() => {
      connectivityManager.setSnapshot({
        state: 'offline',
        rttMs: null,
        navigatorOnline: false,
        capacitorConnected: true,
      });
    });

    const { unmount } = render(<OfflineBanner />);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const banner = screen.getByRole('status');
    expect(banner.textContent).toContain("You're offline — 1 job update will be sent when you reconnect.");
    unmount();
  });

  it('renders saved updates needing attention when online and dead letters exist', async () => {
    vi.spyOn(outbox, 'list').mockResolvedValue([]);
    vi.spyOn(outbox, 'listDead').mockResolvedValue([
      { id: 'd1', booking_id: 'b1', error: 'invalid_start_code' },
    ] as unknown as OutboxMeta[]);

    act(() => {
      connectivityManager.setSnapshot({
        state: 'online',
        rttMs: 50,
        navigatorOnline: true,
        capacitorConnected: true,
      });
    });

    const { unmount } = render(<OfflineBanner />);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const banner = screen.getByRole('status');
    expect(banner.getAttribute('aria-label')).toBe('Saved updates');
    expect(banner.textContent).toContain('1 saved job update needs attention — open the job to fix it.');
    unmount();
  });

  it('is completely hidden when online and zero dead letters exist', async () => {
    vi.spyOn(outbox, 'list').mockResolvedValue([]);
    vi.spyOn(outbox, 'listDead').mockResolvedValue([]);

    act(() => {
      connectivityManager.setSnapshot({
        state: 'online',
        rttMs: 50,
        navigatorOnline: true,
        capacitorConnected: true,
      });
    });

    const { unmount } = render(<OfflineBanner />);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(screen.queryByRole('status')).toBeNull();
    unmount();
  });
});
