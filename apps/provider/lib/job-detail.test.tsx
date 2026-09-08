// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { JobDetailClient } from '../app/(app)/jobs/[id]/job-detail-client';

// The firebase mock captures the onMessages callback so a test can deliver the
// chat snapshot on demand — the same way firebase's onSnapshot fires with the
// current set (possibly empty) after the subscription connects.
const h = vi.hoisted(() => ({
  onMessagesHandlers: [] as Array<(incoming: unknown[]) => void>,
}));

// The booking the server would have loaded. Also still handed to the supabase
// mock below, which now only serves the realtime channel and the actions.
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

// Stable identity: several effects depend on the router, and a fresh object per
// render would re-trigger them.
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'job-1' }),
  useRouter: () => router,
}));

// The outbox backed by memory instead of IndexedDB (jsdom has none), so tests
// can assert what the job screen queued.
vi.mock('./outbox', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./outbox')>();
  return { ...mod, outbox: mod.createOutbox(mod.memoryStore()) };
});

const snapshot = [
  {
    id: 'm1',
    booking_id: 'job-1',
    sender_id: 'cust-1',
    content: 'Hello there',
    created_at: '2026-08-01T10:00:00Z',
  },
];

// RTL cleanup between tests is registered centrally in vitest.setup.ts.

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

// The page is a server component now, so the test drives the client half
// directly with the props the server would have fetched — same component tree
// and same chat behaviour, without needing a server render in jsdom.
function renderPage() {
  return render(
    <JobDetailClient
      id={job.booking.id}
      booking={job.booking}
      payment={null}
      messages={[]}
      reviewed={false}
    />,
  );
}

function skeletonCount() {
  // With the booking arriving as a prop there is no page-level skeleton left,
  // so every match here is the chat skeleton.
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

describe('Provider job screen interactions', () => {
  it('renders a Directions link pointing to the job coordinates', () => {
    renderPage();
    const link = screen.getByRole('link', { name: 'Directions' });
    expect(link.getAttribute('href')).toContain('destination=51.5,-0.1');
  });

  it('uses motion-safe transitions on the swipe handle', () => {
    renderPage();
    const handle = screen.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    expect(handle.className).toContain('motion-safe:transition-transform');
  });

  it('calls navigator.vibrate when pressing Enter on the swipe handle with a 200 fetch stub', async () => {
    const vibrateMock = vi.fn();
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateMock,
      configurable: true,
      writable: true,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ status: 'on_the_way' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );

    renderPage();
    const handle = screen.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    fireEvent.keyDown(handle, { key: 'Enter' });

    expect(vibrateMock).toHaveBeenCalledWith(10);
  });

  it('a network failure queues the transition: status advances locally, the queued pill shows, no alert', async () => {
    const { outbox } = await import('./outbox');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (typeof url === 'string' && url.includes('/api/chat/token')) {
          return new Response(JSON.stringify({ token: 'tok' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        throw new TypeError('Failed to fetch');
      }),
    );

    renderPage();
    const handle = screen.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    fireEvent.keyDown(handle, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getAllByText('Queued — sends when online').length).toBeGreaterThan(0);
    });
    // Optimistic status: the badge reads "On the way" and the next swipe is offered.
    expect(screen.getAllByText('On the way').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Swipe to mark arrived/i })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    const queued = await outbox.list();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ kind: 'status', booking_id: 'job-1', status: 'on_the_way' });
    expect((queued[0] as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('a server error (answered request) is NOT queued: the alert shows and status stays', async () => {
    const { outbox } = await import('./outbox');
    await outbox.replay(async () => 'applied'); // drain anything a previous test left
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (typeof url === 'string' && url.includes('/api/chat/token')) {
          return new Response(JSON.stringify({ token: 'tok' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: 'invalid_status_transition' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );

    renderPage();
    const handle = screen.getByRole('button', {
      name: /Swipe to start route.*Press Enter or Space to confirm/i,
    });
    fireEvent.keyDown(handle, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('no longer available');
    });
    expect(screen.getAllByText('Scheduled').length).toBeGreaterThan(0);
    expect(screen.queryByText('Queued — sends when online')).toBeNull();
    expect(await outbox.list()).toHaveLength(0);
  });
});

