import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepConnected } from './keep-connected';

afterEach(() => vi.useRealTimers());

describe('keepConnected', () => {
  it('retries a failed connect with backoff and stops cleanly', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const unsub = vi.fn();
    const connect = vi
      .fn()
      .mockResolvedValueOnce(undefined) // token fetch failed
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(unsub);

    const stop = keepConnected('test', connect);
    await vi.advanceTimersByTimeAsync(0);
    expect(connect).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5_000); // 1st retry
    expect(connect).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10_000); // 2nd retry, doubled
    expect(connect).toHaveBeenCalledTimes(3);

    stop();
    expect(unsub).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(connect).toHaveBeenCalledTimes(3);
  });

  it('reconnects when the listener reports an error', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let drop: (e?: unknown) => void = () => {};
    const first = vi.fn();
    const connect = vi.fn(async (d: (e?: unknown) => void) => {
      drop = d;
      return connect.mock.calls.length === 1 ? first : vi.fn();
    });

    const stop = keepConnected('test', connect);
    await vi.advanceTimersByTimeAsync(0);
    drop(new Error('permission-denied'));
    expect(first).toHaveBeenCalledTimes(1); // old listener torn down
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connect).toHaveBeenCalledTimes(2);
    stop();
  });
});
