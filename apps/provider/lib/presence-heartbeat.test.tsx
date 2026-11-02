// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const postCurrentLocation = vi.fn(async () => true);
vi.mock('./post-location', () => ({ postCurrentLocation }));

const { PresenceHeartbeat, HEARTBEAT_INTERVAL_MS, ONLINE_CHANGED_EVENT } = await import(
  '../components/presence-heartbeat'
);

const okRes = () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  postCurrentLocation.mockClear();
});

function heartbeats(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(([, init]) => String((init as RequestInit)?.body).includes('heartbeat')).length;
}

describe('PresenceHeartbeat', () => {
  it('beats on mount and every 10 min; sends location only while online', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => okRes());
    vi.stubGlobal('fetch', fetchMock);

    render(<PresenceHeartbeat initialOnline={false} />);
    await act(async () => {});
    expect(heartbeats(fetchMock)).toBe(1);
    expect(postCurrentLocation).not.toHaveBeenCalled(); // offline: never tracked

    act(() => {
      window.dispatchEvent(new CustomEvent(ONLINE_CHANGED_EVENT, { detail: { online: true } }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    });
    expect(heartbeats(fetchMock)).toBe(2);
    expect(postCurrentLocation).toHaveBeenCalledTimes(1);
  });

  it('does not double-beat when the app returns to the foreground early', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => okRes());
    vi.stubGlobal('fetch', fetchMock);
    render(<PresenceHeartbeat initialOnline />);
    await act(async () => {});
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(heartbeats(fetchMock)).toBe(1);
  });
});
