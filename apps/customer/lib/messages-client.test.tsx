// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MessagesClient } from '../app/(dashboard)/messages/messages-client';

// The firebase mock captures the onMessages callback so a test can deliver the
// chat snapshot on demand — the same way firebase's onSnapshot fires with the
// current set (possibly empty) after the subscription connects.
const h = vi.hoisted(() => ({
  onMessagesHandlers: [] as Array<(incoming: unknown[]) => void>,
}));

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => {
    const channel = { on: () => channel, subscribe: vi.fn() };
    return { channel: () => channel, removeChannel: vi.fn() };
  }),
}));

vi.mock('@urban-assist/integrations/firebase/chat-client', () => ({
  subscribeToBookingChat: async (opts: { onMessages: (incoming: unknown[]) => void }) => {
    h.onMessagesHandlers.push(opts.onMessages);
    return () => {};
  },
}));

const conversations = [
  {
    id: 'conv-1',
    short_code: 'ASSIGN01',
    provider: { id: 'prov-1', full_name: 'Alex Rivera', avatar_url: null, phone: null },
    category: { name: 'Home Cleaning' },
    messages: [],
  },
  {
    id: 'conv-2',
    short_code: 'DONE0001',
    provider: { id: 'prov-2', full_name: 'Casey Nguyen', avatar_url: null, phone: null },
    category: { name: 'Plumbing' },
    messages: [],
  },
];

const snapshot = [
  {
    id: 'm1',
    booking_id: 'conv-1',
    sender_id: 'prov-1',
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
});

function openThread() {
  render(<MessagesClient conversations={conversations} userId="cust-1" />);
  fireEvent.click(screen.getAllByRole('button', { name: /Alex Rivera/ })[0]!);
}

function skeletonCount() {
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

describe('MessagesClient thread pending state', () => {
  it('shows the thread skeleton while the conversation chat is loading', async () => {
    // The token fetch never resolves: the pane stays pending — exactly the
    // window between selecting a thread and messages arriving.
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    openThread();

    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    // The conversation list is untouched — no skeleton replaces its rows.
    expect(screen.getAllByRole('button', { name: /Alex Rivera/ }).length).toBeGreaterThan(0);
  });

  it('resolves the skeleton into messages once the chat snapshot arrives', async () => {
    stubTokenFetch();
    openThread();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(async () => {
      h.onMessagesHandlers[0]?.(snapshot);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getAllByText('Hello there').length).toBeGreaterThan(0);
    });
  });

  it('resolves the skeleton to the empty state when the chat has no messages', async () => {
    stubTokenFetch();
    openThread();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    await act(async () => {
      h.onMessagesHandlers[0]?.([]);
    });

    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getAllByText(/No messages yet/).length).toBeGreaterThan(0);
    });
  });

  it('drops the skeleton when the token fetch fails', async () => {
    stubTokenFetch(401);
    openThread();
    await waitFor(() => expect(skeletonCount()).toBeGreaterThan(0));

    // No subscription is ever established — the pane falls back to the empty
    // state instead of staying stuck on the skeleton.
    await waitFor(() => {
      expect(skeletonCount()).toBe(0);
      expect(screen.getAllByText(/No messages yet/).length).toBeGreaterThan(0);
    });
  });
});
