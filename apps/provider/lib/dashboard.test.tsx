// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type * as UI from '@urban-assist/ui';
import { Dashboard } from '../app/(app)/dashboard';

const toastMock = vi.hoisted(() => vi.fn());

vi.mock('@urban-assist/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof UI>();
  return {
    ...actual,
    toast: Object.assign(toastMock, {
      success: vi.fn(),
      error: vi.fn(),
      action: vi.fn(),
    }),
  };
});

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => {
    const channel = { on: () => channel, subscribe: vi.fn() };
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve({ data: [], error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    };
    return { channel: () => channel, removeChannel: vi.fn(), from: () => builder };
  }),
}));

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/',
}));

describe('Dashboard', () => {
  const defaultProfile = {
    id: 'prov-1',
    is_online: false,
    acceptance_rate: 0.95,
    rating_avg: 4.8,
    rating_count: 24,
    kyc_status: 'approved',
  };

  const fixtureJobs = [
    {
      id: 'job-1',
      short_code: 'JOB123',
      scheduled_at: new Date(Date.now() + 3600000).toISOString(),
      status: 'assigned',
      price_pence: 5000,
      total_pence: 6000,
      category: { name: 'Plumbing' },
      address: {
        line1: '10 Downing St',
        postcode: 'SW1A 2AA',
        lat: 51.5,
        lng: -0.1,
      },
    },
  ];

  const defaultProps = {
    profile: defaultProfile,
    jobsToday: fixtureJobs,
    openOffer: null,
    commissionTable: { byCategory: {}, fallback: 1500 },
    weeklyEarnings: [],
    completionRate: 95,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('(a) /api/online 500 -> label still "Offline", toast called, aria-checked unchanged after settle', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      }),
    );

    render(<Dashboard {...defaultProps} />);

    const switches = screen.getAllByRole('switch', { name: /Accept job offers/i });
    const targetSwitch = switches[0];
    expect(targetSwitch.getAttribute('aria-checked')).toBe('false');

    // Click the switch
    await act(async () => {
      fireEvent.click(targetSwitch);
    });

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalledWith('Could not change your status', 'error');
    });

    // After settle, aria-checked is still false and offline label remains
    expect(targetSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.getAllByText('Offline').length).toBeGreaterThanOrEqual(1);
  });

  it('(b) while the fetch is pending the visible label reads the optimistic state', async () => {
    let resolveFetch!: (value: unknown) => void;
    const pendingPromise = new Promise((resolve) => {
      resolveFetch = resolve;
    });

    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pendingPromise));

    render(<Dashboard {...defaultProps} />);

    const switches = screen.getAllByRole('switch', { name: /Accept job offers/i });
    const targetSwitch = switches[0];
    expect(targetSwitch.getAttribute('aria-checked')).toBe('false');

    // Trigger toggle (pending begins)
    await act(async () => {
      fireEvent.click(targetSwitch);
    });

    // During pending, optimistic label should show "Online"
    expect(screen.getAllByText(/Online/i).length).toBeGreaterThanOrEqual(1);

    // Resolve fetch
    await act(async () => {
      resolveFetch({ ok: true, json: async () => ({}) });
    });
  });

  it('(c) "Set up your services" absent', () => {
    render(<Dashboard {...defaultProps} />);
    expect(screen.queryByText(/Set up your services/i)).toBeNull();
  });

  it('(d) hero Directions href contains destination=51.5,-0.1 for the fixture job', () => {
    render(<Dashboard {...defaultProps} />);
    const directionsLink = screen.getByRole('link', { name: 'Directions' });
    expect(directionsLink).toBeDefined();
    expect(directionsLink.getAttribute('href')).toContain('destination=51.5,-0.1');
  });
});
