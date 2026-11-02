import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createEnRouteTracker,
  notificationArea,
  SEND_INTERVAL_MS,
  MAX_TRACKING_MS,
} from './enroute-tracking';

type Cb = (location?: any, error?: any) => void;

function setup(sendImpl: (fix: any) => Promise<boolean> = async () => true) {
  let callback: Cb = () => {};
  const plugin = {
    addWatcher: vi.fn(async (_opts: any, cb: Cb) => {
      callback = cb;
      return 'w1';
    }),
    removeWatcher: vi.fn(async () => {}),
  };
  const send = vi.fn(sendImpl);
  const tracker = createEnRouteTracker({ plugin, send, now: () => Date.now() });
  const emit = (lat: number, time = Date.now()) =>
    callback({ latitude: lat, longitude: -0.12, accuracy: 10, time });
  const fail = () => callback(undefined, { code: 'NOT_AUTHORIZED' });
  return { tracker, plugin, send, emit, fail };
}

afterEach(() => vi.useRealTimers());

describe('en-route tracker', () => {
  it('starts one foreground watcher per booking with a coarse lock-screen area', async () => {
    const { tracker, plugin } = setup();
    await tracker.start('b1', 'SW1A');
    await tracker.start('b1', 'SW1A'); // idempotent
    expect(plugin.addWatcher).toHaveBeenCalledTimes(1);
    expect(plugin.addWatcher.mock.calls[0][0]).toMatchObject({
      backgroundMessage: 'On the way to SW1A',
      distanceFilter: 100,
      stale: false,
    });
    expect(tracker.trackingBookingId).toBe('b1');
  });

  it('sends at most once a minute, always the newest fix', async () => {
    vi.useFakeTimers();
    const { tracker, send, emit } = setup();
    await tracker.start('b1', '');
    emit(51.1);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
    emit(51.2);
    emit(51.3);
    await vi.advanceTimersByTimeAsync(SEND_INTERVAL_MS - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].lat).toBe(51.3); // 51.2 skipped: only the newest matters
  });

  it('re-sends the latest fix after a failure (no signal)', async () => {
    vi.useFakeTimers();
    const { tracker, send, emit } = setup(vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true));
    await tracker.start('b1', '');
    emit(51.1);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(SEND_INTERVAL_MS);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].lat).toBe(51.1);
  });

  it('ignores watcher errors (permission denied): tracking is optional', async () => {
    const { tracker, send, fail } = setup();
    await tracker.start('b1', '');
    fail();
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    expect(tracker.trackingBookingId).toBe('b1');
  });

  it('stop removes the watcher and flushes the last fix immediately', async () => {
    vi.useFakeTimers();
    const { tracker, plugin, send, emit } = setup();
    await tracker.start('b1', '');
    emit(51.1);
    await vi.advanceTimersByTimeAsync(0);
    emit(51.9); // throttled
    await tracker.stop();
    expect(plugin.removeWatcher).toHaveBeenCalledWith({ id: 'w1' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0].lat).toBe(51.9);
    expect(tracker.trackingBookingId).toBeNull();
  });

  it('stops by itself after the safety window', async () => {
    vi.useFakeTimers();
    const { tracker, plugin } = setup();
    await tracker.start('b1', '');
    await vi.advanceTimersByTimeAsync(MAX_TRACKING_MS);
    expect(plugin.removeWatcher).toHaveBeenCalled();
  });
});

describe('notificationArea', () => {
  it('shows only the outward postcode on the lock screen', () => {
    expect(notificationArea('sw1a 2aa')).toBe('SW1A');
    expect(notificationArea('M1 1AE')).toBe('M1');
    expect(notificationArea('10 Downing Street')).toBe('');
    expect(notificationArea(null)).toBe('');
  });
});
