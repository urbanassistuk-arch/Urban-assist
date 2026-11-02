// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { OfflineBanner } from '../components/offline-banner';
import { OutboxReplayer } from '../components/outbox-replayer';
import { connectivityManager } from './connectivity';
import { outbox, OUTBOX_CHANGED, OUTBOX_RETRY, type ReplayReport, type OutboxMeta } from './outbox';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

describe('Adversarial Verification — Milestone 2 UI Transitions & Lifecycle Triggers', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. OfflineBanner State Transitions & Verbatim Copy Under Flapping Network', () => {
    it('accurately transitions across online -> weak (RTT 1500ms) -> offline -> weak -> online', async () => {
      let currentQueued: OutboxMeta[] = [];
      const currentDead: OutboxMeta[] = [];
      vi.spyOn(outbox, 'list').mockImplementation(async () => currentQueued);
      vi.spyOn(outbox, 'listDead').mockImplementation(async () => currentDead);

      // 1. Initial State: Online with 0 queued, 0 dead
      act(() => {
        connectivityManager.setSnapshot({
          state: 'online',
          rttMs: 65,
          navigatorOnline: true,
          capacitorConnected: true,
        });
      });

      const { unmount } = render(<OfflineBanner />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      // Online with no items needing attention must be completely hidden
      expect(screen.queryByRole('status')).toBeNull();

      // 2. Transition: Online -> Weak (RTT 1500ms, 0 queued, 0 dead)
      act(() => {
        connectivityManager.setSnapshot({
          state: 'weak',
          rttMs: 1500,
          navigatorOnline: true,
          capacitorConnected: true,
        });
      });

      let banner = screen.getByRole('status');
      expect(banner).toBeTruthy();
      expect(banner.getAttribute('aria-label')).toBe('Weak connection');
      expect(banner.textContent).toContain('Weak connection — actions may take longer to sync.');
      expect(banner.textContent).toContain('Weak');

      // 3. Queue 2 updates while in weak connection
      currentQueued = [
        { id: 'q1', booking_id: 'b1', kind: 'status', status: 'arrived', created_at: '', attempts: 0, next_attempt_at: null, last_error: null },
        { id: 'q2', booking_id: 'b1', kind: 'status', status: 'in_progress', created_at: '', attempts: 0, next_attempt_at: null, last_error: null },
      ];
      act(() => {
        window.dispatchEvent(new Event(OUTBOX_CHANGED));
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      banner = screen.getByRole('status');
      expect(banner.textContent).toContain('Weak connection (1500ms) — 2 job updates queued and syncing.');
      expect(banner.textContent).toContain('Weak');

      // 4. Transition: Weak -> Offline (complete dropout)
      act(() => {
        connectivityManager.setSnapshot({
          state: 'offline',
          rttMs: null,
          navigatorOnline: false,
          capacitorConnected: true,
        });
      });

      banner = screen.getByRole('status');
      expect(banner.getAttribute('aria-label')).toBe('Offline status');
      expect(banner.textContent).toContain("You're offline — 2 job updates will be sent when you reconnect.");
      // Weak badge must NOT be present in offline state
      expect(banner.textContent).not.toContain('Weak');

      // 5. Transition: Offline with 0 queued items
      currentQueued = [];
      act(() => {
        window.dispatchEvent(new Event(OUTBOX_CHANGED));
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      banner = screen.getByRole('status');
      expect(banner.textContent).toBe("You're offline — job updates will be sent when you reconnect.");

      // 6. Transition: Offline -> Weak (reconnection with high RTT 1200ms and 1 queued update)
      currentQueued = [
        { id: 'q1', booking_id: 'b1', kind: 'status', status: 'arrived', created_at: '', attempts: 0, next_attempt_at: null, last_error: null },
      ];
      act(() => {
        connectivityManager.setSnapshot({
          state: 'weak',
          rttMs: 1200,
          navigatorOnline: true,
          capacitorConnected: true,
        });
        window.dispatchEvent(new Event(OUTBOX_CHANGED));
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      banner = screen.getByRole('status');
      expect(banner.getAttribute('aria-label')).toBe('Weak connection');
      expect(banner.textContent).toContain('Weak connection (1200ms) — 1 job update queued and syncing.');
      expect(banner.textContent).toContain('Weak');

      // 7. Transition: Weak -> Online (all updates processed, 0 dead)
      currentQueued = [];
      act(() => {
        connectivityManager.setSnapshot({
          state: 'online',
          rttMs: 45,
          navigatorOnline: true,
          capacitorConnected: true,
        });
        window.dispatchEvent(new Event(OUTBOX_CHANGED));
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      expect(screen.queryByRole('status')).toBeNull();

      unmount();
    });

    it('displays dead-letter notification when online with verbatim copy', async () => {
      let currentDead: OutboxMeta[] = [
        { id: 'd1', booking_id: 'b1', error: 'invalid_start_code' } as unknown as OutboxMeta,
      ];
      vi.spyOn(outbox, 'list').mockResolvedValue([]);
      vi.spyOn(outbox, 'listDead').mockImplementation(async () => currentDead);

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
        await new Promise((r) => setTimeout(r, 10));
      });

      // 1 dead letter online
      let banner = screen.getByRole('status');
      expect(banner.getAttribute('aria-label')).toBe('Saved updates');
      expect(banner.textContent).toBe('1 saved job update needs attention — open the job to fix it.');

      // 3 dead letters online
      currentDead = [
        { id: 'd1', booking_id: 'b1', error: 'invalid_start_code' },
        { id: 'd2', booking_id: 'b2', error: 'invalid_status_transition' },
        { id: 'd3', booking_id: 'b3', error: 'http_400' },
      ] as unknown as OutboxMeta[];
      act(() => {
        window.dispatchEvent(new Event(OUTBOX_CHANGED));
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });

      banner = screen.getByRole('status');
      expect(banner.getAttribute('aria-label')).toBe('Saved updates');
      expect(banner.textContent).toBe('3 saved job updates need attention — open the job to fix them.');

      unmount();
    });

    it('exhaustively verifies verbatim copy matching across all state combinations', async () => {
      let currentQueued: OutboxMeta[] = [];
      let currentDead: OutboxMeta[] = [];
      vi.spyOn(outbox, 'list').mockImplementation(async () => currentQueued);
      vi.spyOn(outbox, 'listDead').mockImplementation(async () => currentDead);

      const { unmount } = render(<OfflineBanner />);

      async function assertBannerState(
        state: 'online' | 'weak' | 'offline',
        rttMs: number | null,
        queuedCount: number,
        deadCount: number,
        expectedAria: string | null,
        expectedText: string | null,
      ) {
        currentQueued = Array.from({ length: queuedCount }, (_, i) => ({ id: `q${i}` })) as unknown as OutboxMeta[];
        currentDead = Array.from({ length: deadCount }, (_, i) => ({ id: `d${i}` })) as unknown as OutboxMeta[];

        act(() => {
          connectivityManager.setSnapshot({
            state,
            rttMs,
            navigatorOnline: state !== 'offline',
            capacitorConnected: true,
          });
          window.dispatchEvent(new Event(OUTBOX_CHANGED));
        });

        await act(async () => {
          await new Promise((r) => setTimeout(r, 10));
        });

        if (expectedText === null) {
          expect(screen.queryByRole('status')).toBeNull();
        } else {
          const banner = screen.getByRole('status');
          expect(banner.getAttribute('aria-label')).toBe(expectedAria);
          expect(banner.textContent).toContain(expectedText);
        }
      }

      // Online combinations
      await assertBannerState('online', 50, 0, 0, null, null);
      await assertBannerState('online', 50, 2, 0, null, null); // queued without dead while online is hidden
      await assertBannerState('online', 50, 0, 1, 'Saved updates', '1 saved job update needs attention — open the job to fix it.');
      await assertBannerState('online', 50, 0, 4, 'Saved updates', '4 saved job updates need attention — open the job to fix them.');

      // Weak combinations
      await assertBannerState('weak', 1400, 0, 0, 'Weak connection', 'Weak connection — actions may take longer to sync.');
      await assertBannerState('weak', 1500, 1, 0, 'Weak connection', 'Weak connection (1500ms) — 1 job update queued and syncing.');
      await assertBannerState('weak', 1600, 3, 0, 'Weak connection', 'Weak connection (1600ms) — 3 job updates queued and syncing.');
      await assertBannerState('weak', 1400, 0, 1, 'Weak connection', 'Weak connection — 1 saved job update needs attention before it can be sent.');
      await assertBannerState('weak', 1400, 2, 2, 'Weak connection', 'Weak connection — 2 saved job updates need attention before they can be sent.');

      // Offline combinations
      await assertBannerState('offline', null, 0, 0, 'Offline status', "You're offline — job updates will be sent when you reconnect.");
      await assertBannerState('offline', null, 1, 0, 'Offline status', "You're offline — 1 job update will be sent when you reconnect.");
      await assertBannerState('offline', null, 5, 0, 'Offline status', "You're offline — 5 job updates will be sent when you reconnect.");
      await assertBannerState('offline', null, 0, 1, 'Offline status', "You're offline — 1 saved job update needs attention before it can be sent.");
      await assertBannerState('offline', null, 0, 3, 'Offline status', "You're offline — 3 saved job updates need attention before they can be sent.");
      await assertBannerState('offline', null, 1, 1, 'Offline status', "You're offline — 1 job update queued, and 1 needs attention first.");
      await assertBannerState('offline', null, 3, 2, 'Offline status', "You're offline — 3 job updates queued, and 2 need attention first.");

      unmount();
    });

    it('survives rapid flapping stress (50 cycles) without UI crash or memory leaks', async () => {
      const currentQueued: OutboxMeta[] = [{ id: 'q1' } as unknown as OutboxMeta];
      const currentDead: OutboxMeta[] = [];
      vi.spyOn(outbox, 'list').mockImplementation(async () => currentQueued);
      vi.spyOn(outbox, 'listDead').mockImplementation(async () => currentDead);

      const { unmount } = render(<OfflineBanner />);

      const states: Array<'online' | 'weak' | 'offline'> = ['online', 'weak', 'offline'];
      for (let i = 0; i < 50; i++) {
        const state = states[i % 3];
        const rttMs = state === 'weak' ? 1000 + (i * 20) : state === 'online' ? 50 : null;
        act(() => {
          connectivityManager.setSnapshot({
            state,
            rttMs,
            navigatorOnline: state !== 'offline',
            capacitorConnected: true,
          });
        });
      }

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      // Final state was states[49 % 3] = states[1] = 'weak' with rttMs = 1980
      const banner = screen.getByRole('status');
      expect(banner.getAttribute('aria-label')).toBe('Weak connection');
      expect(banner.textContent).toContain('Weak connection (1980ms) — 1 job update queued and syncing.');

      unmount();
    });
  });

  describe('2. OutboxReplayer Auto-Replay Triggers & Concurrency Mutex', () => {
    it('triggers replay on native App resume (appStateChange: isActive: true)', async () => {
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

      const replayCalls: number[] = [];
      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };
      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        replayCalls.push(Date.now());
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      // 1 initial replay on mount
      expect(replayCalls.length).toBe(1);

      // Trigger native app resume
      await act(async () => {
        await (App as unknown as { notifyListeners: (event: string, data: unknown) => Promise<void> }).notifyListeners('appStateChange', { isActive: true });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      // Trigger inactive state — should NOT trigger an extra replay
      await act(async () => {
        await (App as unknown as { notifyListeners: (event: string, data: unknown) => Promise<void> }).notifyListeners('appStateChange', { isActive: false });
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      unmount();
    });

    it('triggers replay on Web visibilitychange when transitioning to visible', async () => {
      const replayCalls: number[] = [];
      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };
      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        replayCalls.push(Date.now());
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(1); // mount

      // Simulate visibilitychange -> visible
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });

      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      // Simulate visibilitychange -> hidden (should NOT replay)
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });

      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      unmount();
    });

    it('triggers replay on window focus event', async () => {
      const replayCalls: number[] = [];
      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };
      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        replayCalls.push(Date.now());
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(1); // mount

      await act(async () => {
        window.dispatchEvent(new Event('focus'));
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      unmount();
    });

    it('triggers replay on user OUTBOX_RETRY custom event', async () => {
      const replayCalls: number[] = [];
      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };
      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        replayCalls.push(Date.now());
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(1); // mount

      await act(async () => {
        window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      unmount();
    });

    it('triggers replay on network transition from offline/weak to online', async () => {
      act(() => {
        connectivityManager.setSnapshot({
          state: 'offline',
          rttMs: null,
          navigatorOnline: false,
          capacitorConnected: true,
        });
      });

      const replayCalls: number[] = [];
      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };
      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        replayCalls.push(Date.now());
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(1); // mount

      // Offline -> Weak: should NOT trigger reconnect replay (must reach online)
      act(() => {
        connectivityManager.setSnapshot({
          state: 'weak',
          rttMs: 1500,
          navigatorOnline: true,
          capacitorConnected: true,
        });
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(1);

      // Weak -> Online: triggers reconnect replay!
      act(() => {
        connectivityManager.setSnapshot({
          state: 'online',
          rttMs: 50,
          navigatorOnline: true,
          capacitorConnected: true,
        });
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      // Online -> Offline -> Online
      act(() => {
        connectivityManager.setSnapshot({
          state: 'offline',
          rttMs: null,
          navigatorOnline: false,
          capacitorConnected: true,
        });
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(2);

      act(() => {
        connectivityManager.setSnapshot({
          state: 'online',
          rttMs: 40,
          navigatorOnline: true,
          capacitorConnected: true,
        });
      });

      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      expect(replayCalls.length).toBe(3);

      unmount();
    });

    it('enforces concurrency mutex and executes coalesced rerun under lifecycle storm', async () => {
      let concurrentActive = 0;
      let maxConcurrency = 0;
      let totalExecutions = 0;

      const dummyReport: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };

      vi.spyOn(outbox, 'replay').mockImplementation(async () => {
        concurrentActive++;
        maxConcurrency = Math.max(maxConcurrency, concurrentActive);
        totalExecutions++;
        // Simulate real asynchronous I/O delay
        await new Promise((r) => setTimeout(r, 40));
        concurrentActive--;
        return dummyReport;
      });

      const { unmount } = render(<OutboxReplayer />);

      // Concurrently dispatch a storm of 20 lifecycle events while the first replay is in flight
      await act(async () => {
        for (let i = 0; i < 20; i++) {
          window.dispatchEvent(new Event('focus'));
          window.dispatchEvent(new CustomEvent(OUTBOX_RETRY));
        }
        // Wait for all microtasks and async timers to settle
        await new Promise((r) => setTimeout(r, 150));
      });

      // Strict Mutex Assertion: concurrent active executions must never exceed 1
      expect(maxConcurrency).toBe(1);
      // Coalesced rerun assertion: exactly 2 passes occur (in-flight + 1 coalesced rerun)
      expect(totalExecutions).toBe(2);

      unmount();
    });
  });
});
