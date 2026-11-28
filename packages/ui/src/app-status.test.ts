// @vitest-environment jsdom
import * as React from 'react';
import { render, act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppStatus,
  VISIBILITY_COOLDOWN_MS,
  decideAppStatus,
  shouldCheckOnVisible,
} from './app-status';

describe('decideAppStatus', () => {
  it('shows nothing before the first response', () => {
    expect(decideAppStatus(null, 100)).toEqual({ maintenance: false, message: '', reloadRequired: false });
  });

  it('flags maintenance with its message', () => {
    expect(decideAppStatus({ maintenance: true, message: 'Back at 9', minBuildTime: 0 }, 100)).toEqual({
      maintenance: true,
      message: 'Back at 9',
      reloadRequired: false,
    });
  });

  it('requires a reload only when the server minimum is newer than this bundle', () => {
    const base = { maintenance: false, message: '' };
    expect(decideAppStatus({ ...base, minBuildTime: 200 }, 100).reloadRequired).toBe(true);
    expect(decideAppStatus({ ...base, minBuildTime: 100 }, 100).reloadRequired).toBe(false);
    expect(decideAppStatus({ ...base, minBuildTime: 50 }, 100).reloadRequired).toBe(false);
  });

  it('never nags a bundle without a build time (dev, tests)', () => {
    expect(decideAppStatus({ maintenance: false, message: '', minBuildTime: 999 }, 0).reloadRequired).toBe(false);
    expect(decideAppStatus({ maintenance: false, message: '', minBuildTime: 999 }, NaN).reloadRequired).toBe(false);
  });
});

describe('shouldCheckOnVisible', () => {
  it('blocks checks within 30 seconds and allows checks once the cooldown elapses', () => {
    const start = 1_000_000;
    expect(shouldCheckOnVisible(start, start + VISIBILITY_COOLDOWN_MS - 1)).toBe(false);
    expect(shouldCheckOnVisible(start, start + VISIBILITY_COOLDOWN_MS)).toBe(true);
  });
});

describe('AppStatus visibilitychange cooldown', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ignores visibilitychange re-checks within 30s and runs one after 30s', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ maintenance: false, message: '', minBuildTime: 0 }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });

    await act(async () => {
      render(React.createElement(AppStatus, { buildTime: 100 }));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(10_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(20_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
