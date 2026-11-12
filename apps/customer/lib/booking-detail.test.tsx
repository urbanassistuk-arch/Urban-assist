// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { BookingDetail } from '../app/(dashboard)/bookings/[id]/booking-detail';

// The firebase mock captures the onMessages callback so a test can deliver the
// chat snapshot on demand — the same way firebase's onSnapshot fires with the
// current set (possibly empty) after the subscription connects.
const h = vi.hoisted(() => ({
  onMessagesHandlers: [] as Array<(incoming: unknown[]) => void>,
  rowHandlers: [] as Array<(p: { new: Record<string, unknown> }) => void>,
  statusHandlers: [] as Array<(events: Array<{ status: string; occurred_at: string }>) => void>,
}));

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => {
    const channel = {
      on: (_event: string, filter: { table?: string }, cb: (p: { new: Record<string, unknown> }) => void) => {
        if (filter?.table === 'bookings') h.rowHandlers.push(cb);
        return channel;
      },
      subscribe: vi.fn(),
    };
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve({ data: [], error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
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
  subscribeToBookingStatus: async (opts: {
    onEvents: (events: Array<{ status: string; occurred_at: string }>) => void;
  }) => {
    h.statusHandlers.push(opts.onEvents);
    return () => {};
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const booking = {
  id: 'bk-1',
  short_code: 'ASSIGN01',
  status: 'assigned',
  category: { name: 'Home Cleaning' },
  customer_id: 'cust-1',
  provider_id: 'prov-1',
  provider: {
    id: 'prov-1',
    full_name: 'Alex Rivera',
    avatar_url: null,
    phone: null,
    rating_avg: 4.8,
  },
  scheduled_at: '2026-08-20T10:00:00Z',
  address: { line1: '14 Test Street', line2: null, city: 'London', postcode: 'N1 0PQ' },
  price_pence: 4500,
  vat_pence: 900,
  total_pence: 5400,
  payment_method: 'card',
};

const payment = { status: 'succeeded' };

const snapshot = [
  {
    id: 'm1',
    booking_id: 'bk-1',
    sender_id: 'prov-1',
    content: 'Hello there',
    created_at: '2026-08-01T10:00:00Z',
  },
];

// RTL cleanup between tests is registered centrally in vitest.setup.ts.

beforeEach(() => {
  vi.unstubAllGlobals();
  h.onMessagesHandlers.length = 0;
  h.rowHandlers.length = 0;
  h.statusHandlers.length = 0;
  // jsdom does not implement element scrolling; the pane scroll effect calls it
  // whenever the selected thread or its history changes.
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  // K2: LiveStatusTrack is dynamic (ssr:false) so it renders its fallback here;
  // matchMedia is stubbed for the components that still query it.
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

function renderDetail() {
  return render(
    <BookingDetail booking={booking} payment={payment} hasReview={false} startCode={null} />,
  );
}

function skeletonCount() {
  // LiveStatusTrack also carries role="status", so scope to the chat skeleton's
  // aria-busy marker.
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

describe('BookingDetail chat pending state', () => {
  it('shows the chat skeleton while the conversation is loading', async () => {
    // The token fetch never resolves: the pane stays pending — exactly the
    // window between the page mounting and messages arriving.
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    renderDetail();

    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    // The rest of the booking page is real content, not skeletonized.
    expect(screen.getByText('Alex Rivera')).toBeTruthy();
  });

  it('resolves the skeleton into messages once the chat snapshot arrives', async () => {
    stubTokenFetch();
    renderDetail();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(async () => {
      h.onMessagesHandlers[0]?.(snapshot);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText('Hello there')).toBeTruthy();
    });
  });

  it('resolves the skeleton to the empty state when the chat has no messages', async () => {
    stubTokenFetch();
    renderDetail();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(async () => {
      h.onMessagesHandlers[0]?.([]);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText(/No messages yet — say hi/)).toBeTruthy();
    });
  });

  it('drops the skeleton when the token fetch fails', async () => {
    stubTokenFetch(401);
    renderDetail();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    // No subscription is ever established — the pane falls back to the empty
    // state instead of staying stuck on the skeleton.
    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getByText(/No messages yet — say hi/)).toBeTruthy();
    });
  });
});

describe('BookingDetail status channels', () => {
  it('a lagging Firestore event cannot roll back a newer Supabase status', async () => {
    stubTokenFetch();
    renderDetail();
    await waitFor(() => expect(h.statusHandlers.length).toBeGreaterThan(0));
    await waitFor(() => expect(h.rowHandlers.length).toBeGreaterThan(0));

    act(() => h.rowHandlers.forEach((cb) => cb({ new: { status: 'completed' } })));
    // "On the way" also appears in the step tracker, so compare counts, not absence.
    const onTheWay = () => screen.queryAllByText('On the way').length;
    const completed = () => screen.queryAllByText('Completed').length;
    const before = { onTheWay: onTheWay(), completed: completed() };
    // Stream event that happened before the row update arrived.
    act(() =>
      h.statusHandlers.forEach((cb) =>
        cb([{ status: 'on_the_way', occurred_at: new Date(Date.now() - 60_000).toISOString() }]),
      ),
    );
    expect({ onTheWay: onTheWay(), completed: completed() }).toEqual(before);

    // A genuinely newer stream event still applies.
    act(() =>
      h.statusHandlers.forEach((cb) =>
        cb([{ status: 'on_the_way', occurred_at: new Date(Date.now() + 60_000).toISOString() }]),
      ),
    );
    await waitFor(() => expect(onTheWay()).toBeGreaterThan(before.onTheWay));
  });
});
