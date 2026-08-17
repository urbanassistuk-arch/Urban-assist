// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import JobDetailPage from '../app/(app)/jobs/[id]/page';

// The firebase mock captures the onMessages callback so a test can deliver the
// chat snapshot on demand — the same way firebase's onSnapshot fires with the
// current set (possibly empty) after the subscription connects.
const h = vi.hoisted(() => ({
  onMessagesHandlers: [] as Array<(incoming: unknown[]) => void>,
}));

// The page loads its booking through the supabase client before rendering the
// chat card, so the mock hands back a booked job for the single() queries.
const job = vi.hoisted(() => ({
  booking: {
    id: 'job-1',
    short_code: 'JOB0001',
    status: 'assigned',
    category: { name: 'Home Cleaning' },
    customer: { id: 'cust-1', full_name: 'Jordan Lee', phone: null, avatar_url: null },
    address: {
      line1: '14 Test Street',
      line2: null,
      city: 'London',
      postcode: 'N1 0PQ',
      lat: 51.5,
      lng: -0.1,
    },
    provider_id: 'prov-1',
    price_pence: 4500,
    vat_pence: 900,
    total_pence: 5400,
    payment_method: 'card',
  },
}));

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => {
    const channel = { on: () => channel, subscribe: vi.fn() };
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve({ data: [], error: null }),
      single: () => Promise.resolve({ data: job.booking, error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
    };
    return { channel: () => channel, removeChannel: vi.fn(), from: () => builder };
  }),
}));

vi.mock('@urban-assist/integrations/firebase/chat-client', () => ({
  subscribeToBookingChat: async (opts: { onMessages: (incoming: unknown[]) => void }) => {
    h.onMessagesHandlers.push(opts.onMessages);
    return () => {};
  },
}));

vi.mock('@urban-assist/integrations/firebase/status-client', () => ({
  subscribeToBookingStatus: async () => () => {},
}));

// The router must be a stable identity — the page's loadData effect depends on
// it, and a fresh object per render would re-trigger the effect (and the
// message backfill) on every render.
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'job-1' }),
  useRouter: () => router,
}));

const snapshot = [
  {
    id: 'm1',
    booking_id: 'job-1',
    sender_id: 'cust-1',
    content: 'Hello there',
    created_at: '2026-08-01T10:00:00Z',
  },
];

// vitest runs without global afterEach, so @testing-library/react's auto-cleanup
// never registers. Without this, components from earlier tests stay mounted and
// their stale skeletons (or empty states) pollute the queries of later tests.
afterEach(() => cleanup());

beforeEach(() => {
  vi.unstubAllGlobals();
  h.onMessagesHandlers.length = 0;
  // jsdom does not implement element scrolling; the pane scroll effect calls it
  // whenever the selected thread or its history changes.
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  // The page requests the provider's position on mount to build the routing
  // map URL; jsdom's geolocation is a throwing stub, so silence it.
  Object.defineProperty(navigator, 'geolocation', {
    value: {
      getCurrentPosition: vi.fn((success: (pos: unknown) => void) =>
        success({ coords: { latitude: 51.5, longitude: -0.1 } }),
      ),
    },
    configurable: true,
  });
});

function renderPage() {
  return render(<JobDetailPage />);
}

function skeletonCount() {
  // The route-level PageSkeleton also carries role="status" + aria-busy, but it
  // unmounts as soon as loadData resolves — by the time the chat card is on
  // screen, any remaining match is the chat skeleton.
  return document.querySelectorAll('[role="status"][aria-busy="true"]').length;
}

function stubTokenFetch(status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ token: 'tok' }), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );
}

describe('Provider job page chat pending state', () => {
  it('shows the chat skeleton while the conversation is loading', async () => {
    // The token fetch never resolves: the pane stays pending — exactly the
    // window between the page loading and messages arriving.
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    renderPage();

    // The page skeleton gives way to the job card (PageSkeleton unmounts)…
    await screen.findByText(/Chat with Customer/);
    // …and the chat pane shows its skeleton while firebase chat is pending.
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    // The rest of the job card is real content, not skeletonized.
    expect(screen.getByText('Jordan Lee')).toBeTruthy();
  });

  it('resolves the skeleton into messages once the chat snapshot arrives', async () => {
    stubTokenFetch();
    renderPage();
    await screen.findByText(/Chat with Customer/);
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(() => {
      h.onMessagesHandlers[0]?.(snapshot);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText('Hello there')).toBeTruthy();
    });
  });

  it('resolves the skeleton to the empty state when the chat has no messages', async () => {
    stubTokenFetch();
    renderPage();
    await screen.findByText(/Chat with Customer/);
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(() => {
      h.onMessagesHandlers[0]?.([]);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText(/No messages\. Send a message to start communicating/)).toBeTruthy();
    });
  });

  it('drops the skeleton when the token fetch fails', async () => {
    // Hold the token fetch open so the pending window is observable, then fail
    // it with 401 — the pane must fall back to the empty state, not stick.
    let failTokenFetch!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            failTokenFetch = resolve;
          }),
      ),
    );
    renderPage();
    await screen.findByText(/Chat with Customer/);
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(() => {
      failTokenFetch(
        new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      );
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText(/No messages\. Send a message to start communicating/)).toBeTruthy();
    });
  });
});
