// @vitest-environment jsdom
/**
 * packages/native/src/push-lifecycle.adversarial.test.ts (@urban-assist/native)
 *
 * Milestone 3 Adversarial Challenge Suite: Push, Lifecycle & Haptics
 * Empirical verification of:
 * 1. Push Notification Channel & Listeners:
 *    - Channel creation with Importance.High (4) on Android 8.0+
 *    - All 4 listeners (registration, registrationError, pushNotificationReceived, pushNotificationActionPerformed)
 *      registered strictly BEFORE PushNotifications.register()
 *    - Device string bounds (<= 90 chars, never exceeds 100) and backend schema validation
 *    - Deep link payload routing parsing (null, empty, malformed, precedence, external URLs)
 * 2. Hardware Back Button:
 *    - Nested sub-routes (/jobs/xyz, /jobs/xyz/verify, /profile/settings) -> router.back()
 *    - Root dashboard (/ or /dashboard or '') -> App.exitApp()
 *    - Double-tap exit logic and timing windows
 *    - Back button rapid firing resilience (100 rapid presses in burst)
 *    - Teardown cleanup
 * 3. Haptics:
 *    - Native styles and notification types mapping
 *    - Graceful web vibration fallback
 *    - Hardware failure / exception recovery
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// State trackers for mock bridges
let mockIsNative = true;
let mockPlatform: 'android' | 'ios' | 'web' = 'android';
let mockCreatedChannel: any = null;
let mockChannelShouldThrow = false;
let mockRegisteredToken: string | null = null;
let mockRegistrationCalled = false;
let mockListenersAttachedBeforeRegister: string[] = [];
const mockListenerMap = new Map<string, Array<(...args: any[]) => void>>();
let mockPermissionState: 'granted' | 'denied' = 'granted';
let mockFetchCalls: Array<{ url: string; options: any }> = [];

let mockAppExitCalled = false;
const mockAppListeners = new Map<string, Array<(...args: any[]) => void>>();

let mockHapticsHistory: Array<{ method: string; options?: any }> = [];
let mockHapticsShouldThrow = false;
let mockVibrateHistory: Array<number | number[]> = [];

// Mock Capacitor Core
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => mockIsNative),
    getPlatform: vi.fn(() => mockPlatform),
  },
}));

// Mock Capacitor Push Notifications
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    createChannel: vi.fn(async (options: any) => {
      if (mockChannelShouldThrow) {
        throw new Error('PushChannelError: Failed to create channel on Android OEM');
      }
      mockCreatedChannel = options;
    }),
    checkPermissions: vi.fn(async () => ({ receive: mockPermissionState })),
    requestPermissions: vi.fn(async () => ({ receive: mockPermissionState })),
    addListener: vi.fn(async (eventName: string, callback: (...args: any[]) => void) => {
      if (!mockRegistrationCalled) {
        mockListenersAttachedBeforeRegister.push(eventName);
      }
      if (!mockListenerMap.has(eventName)) {
        mockListenerMap.set(eventName, []);
      }
      mockListenerMap.get(eventName)!.push(callback);
      return {
        remove: vi.fn(async () => {
          const list = mockListenerMap.get(eventName) || [];
          mockListenerMap.set(eventName, list.filter((cb) => cb !== callback));
        }),
      };
    }),
    register: vi.fn(async () => {
      mockRegistrationCalled = true;
      mockRegisteredToken = 'fcm-token-adversarial-test-999';
      // Simulate immediate token delivery to pre-attached registration listener
      const regCbs = mockListenerMap.get('registration') || [];
      for (const cb of regCbs) {
        await cb({ value: mockRegisteredToken });
      }
    }),
    removeAllListeners: vi.fn(async () => {
      mockListenerMap.clear();
    }),
    unregister: vi.fn(async () => {
      mockRegistrationCalled = false;
      mockRegisteredToken = null;
    }),
  },
}));

// Mock Capacitor App
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn((eventName: string, callback: (...args: any[]) => void) => {
      if (!mockAppListeners.has(eventName)) {
        mockAppListeners.set(eventName, []);
      }
      mockAppListeners.get(eventName)!.push(callback);
      return Promise.resolve({
        remove: vi.fn(async () => {
          const list = mockAppListeners.get(eventName) || [];
          mockAppListeners.set(eventName, list.filter((cb) => cb !== callback));
        }),
      });
    }),
    exitApp: vi.fn(() => {
      mockAppExitCalled = true;
    }),
  },
}));

// Mock Capacitor Haptics
vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: {
    Light: 'LIGHT',
    Medium: 'MEDIUM',
    Heavy: 'HEAVY',
  },
  NotificationType: {
    Success: 'SUCCESS',
    Warning: 'WARNING',
    Error: 'ERROR',
  },
  Haptics: {
    impact: vi.fn(async (options: any) => {
      if (mockHapticsShouldThrow) {
        throw new Error('HardwareMotorMalfunction');
      }
      mockHapticsHistory.push({ method: 'impact', options });
    }),
    notification: vi.fn(async (options: any) => {
      if (mockHapticsShouldThrow) {
        throw new Error('HardwareMotorMalfunction');
      }
      mockHapticsHistory.push({ method: 'notification', options });
    }),
    vibrate: vi.fn(async (options: any) => {
      if (mockHapticsShouldThrow) {
        throw new Error('HardwareMotorMalfunction');
      }
      mockHapticsHistory.push({ method: 'vibrate', options });
    }),
  },
}));

// Import implementations under test
import {
  JOB_OFFERS_CHANNEL_ID,
  createJobOffersChannel,
  registerDeviceToken,
  registerNativePushNotifications,
  unregisterNativePushNotifications,
} from './push';

import {
  setupHardwareBackButton,
  setupAppLifecycleListeners,
} from './app-lifecycle';

import {
  triggerHapticFeedback,
  buzz,
} from './haptics';

// FCM Token backend validation oracle matching app/api/fcm-token/route.ts:
// token: z.string().trim().min(1).max(4096), device: z.string().trim().max(100).optional()
function validateFcmTokenPayload(payload: { token?: any; device?: any }): boolean {
  if (typeof payload.token !== 'string') return false;
  const trimmedToken = payload.token.trim();
  if (trimmedToken.length < 1 || trimmedToken.length > 4096) return false;
  if (payload.device !== undefined) {
    if (typeof payload.device !== 'string') return false;
    const trimmedDevice = payload.device.trim();
    if (trimmedDevice.length > 100) return false;
  }
  return true;
}

describe('Milestone 3 Adversarial Challenge: Push, Lifecycle & Haptics', () => {
  beforeEach(() => {
    mockIsNative = true;
    mockPlatform = 'android';
    mockCreatedChannel = null;
    mockChannelShouldThrow = false;
    mockRegisteredToken = null;
    mockRegistrationCalled = false;
    mockListenersAttachedBeforeRegister = [];
    mockListenerMap.clear();
    mockPermissionState = 'granted';
    mockFetchCalls = [];

    mockAppExitCalled = false;
    mockAppListeners.clear();

    mockHapticsHistory = [];
    mockHapticsShouldThrow = false;
    mockVibrateHistory = [];

    // Setup mock global fetch
    global.fetch = vi.fn(async (url: any, options: any) => {
      mockFetchCalls.push({ url: String(url), options });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      } as any;
    });

    // Setup mock navigator.vibrate
    Object.defineProperty(navigator, 'vibrate', {
      value: vi.fn((pattern: number | number[]) => {
        mockVibrateHistory.push(pattern);
        return true;
      }),
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // CHALLENGE 1: Push Notification Channel & Listeners
  // ==========================================================================
  describe('Challenge 1: Push Notification Channel & Listeners', () => {
    it('1.1: Creates Android Notification Channel with Importance.High (4) on Android platform', async () => {
      await createJobOffersChannel();

      expect(mockCreatedChannel).not.toBeNull();
      expect(mockCreatedChannel.id).toBe(JOB_OFFERS_CHANNEL_ID);
      expect(mockCreatedChannel.id).toBe('job_offers');
      expect(mockCreatedChannel.importance).toBe(4); // Importance.High (API 26+)
      expect(mockCreatedChannel.visibility).toBe(1); // Lockscreen public
      expect(mockCreatedChannel.vibration).toBe(true);
      expect(mockCreatedChannel.lights).toBe(true);
      expect(mockCreatedChannel.lightColor).toBe('#FF6E42'); // Urban Assist Ember accent
    });

    it('1.2: Channel creation safely no-ops on non-Android platforms (iOS and Web)', async () => {
      mockPlatform = 'ios';
      await createJobOffersChannel();
      expect(mockCreatedChannel).toBeNull();

      mockPlatform = 'web';
      mockIsNative = false;
      await createJobOffersChannel();
      expect(mockCreatedChannel).toBeNull();
    });

    it('1.3: Channel creation gracefully absorbs native plugin exceptions without crashing', async () => {
      mockChannelShouldThrow = true;
      let errorThrown = false;
      try {
        await createJobOffersChannel();
      } catch {
        errorThrown = true;
      }
      expect(errorThrown).toBe(false); // Must not throw or crash app startup
    });

    it('1.4: Strictly registers ALL required listeners BEFORE calling PushNotifications.register()', async () => {
      const router = { push: vi.fn() };
      const onLead = vi.fn();

      await registerNativePushNotifications(router, onLead);

      // Verify that registration happened
      expect(mockRegistrationCalled).toBe(true);

      // Verify all 4 listeners were attached BEFORE register() was executed
      expect(mockListenersAttachedBeforeRegister).toContain('registration');
      expect(mockListenersAttachedBeforeRegister).toContain('registrationError');
      expect(mockListenersAttachedBeforeRegister).toContain('pushNotificationReceived');
      expect(mockListenersAttachedBeforeRegister).toContain('pushNotificationActionPerformed');

      // Verify total listeners count before register
      expect(mockListenersAttachedBeforeRegister.length).toBe(4);
    });

    it('1.5: Immediate token emission on cold launch is successfully processed by pre-attached listener', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);

      // The mock register() immediately triggers the 'registration' callback
      // registerDeviceToken should have been triggered
      expect(mockFetchCalls).toHaveLength(1);
      expect(mockFetchCalls[0].url).toBe('/api/fcm-token');
      const body = JSON.parse(mockFetchCalls[0].options.body);
      expect(body.token).toBe('fcm-token-adversarial-test-999');
      expect(body.device).toContain('Android APK');
    });

    it('1.6: Halts push setup cleanly without registering if permissions are denied', async () => {
      mockPermissionState = 'denied';
      const router = { push: vi.fn() };

      await registerNativePushNotifications(router);

      expect(mockRegistrationCalled).toBe(false);
      expect(mockListenersAttachedBeforeRegister).toHaveLength(0);
      expect(mockCreatedChannel).toBeNull();
    });

    it('1.7: Device string bounds: strictly <= 90 characters and never exceeds 100 under adversarial User-Agents', async () => {
      const adversarialUserAgents = [
        // Standard Android mobile user agent
        'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro Build/UD1A.230803.041; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36',
        // Extremely long string (10,000 characters)
        'A'.repeat(10_000),
        // Empty user agent
        '',
        // Whitespace only
        '     ',
        // Special characters and Unicode
        '🔧 Urban Assist Pro™ / \uD83D\uDD25 Special \n\r\t \x00\x1f End-Of-String test',
        // Exactly 65 characters
        'X'.repeat(65),
        // Exactly 66 characters
        'Y'.repeat(66),
      ];

      for (const ua of adversarialUserAgents) {
        Object.defineProperty(window.navigator, 'userAgent', {
          value: ua,
          writable: true,
          configurable: true,
        });

        mockFetchCalls = [];
        const success = await registerDeviceToken('mock-token-abc');
        expect(success).toBe(true);
        expect(mockFetchCalls).toHaveLength(1);

        const body = JSON.parse(mockFetchCalls[0].options.body);
        const deviceString = body.device;

        // Assertion 1: Device string length <= 90 characters (satisfies prompt requirement)
        expect(deviceString.length).toBeLessThanOrEqual(90);

        // Assertion 2: Device string length strictly <= 100 characters (satisfies backend schema)
        expect(deviceString.length).toBeLessThanOrEqual(100);

        // Assertion 3: Satisfies backend Zod schema validation oracle
        expect(validateFcmTokenPayload(body)).toBe(true);
      }
    });

    it('1.8: Deep link payload routing: parses valid job and offer URLs accurately', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);

      const actionHandlers = mockListenerMap.get('pushNotificationActionPerformed') || [];
      expect(actionHandlers.length).toBe(1);
      const handler = actionHandlers[0];

      // Route 1: offer_id
      handler({
        actionId: 'tap',
        notification: { data: { offer_id: 'off-heating-8821' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/offers/off-heating-8821');

      // Route 2: booking_id
      handler({
        actionId: 'tap',
        notification: { data: { booking_id: 'book-plumbing-401' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/jobs/book-plumbing-401');

      // Route 3: job_id
      handler({
        actionId: 'tap',
        notification: { data: { job_id: 'job-electrical-502' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/jobs/job-electrical-502');

      // Route 4: custom relative url
      handler({
        actionId: 'tap',
        notification: { data: { url: '/profile/credentials' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/profile/credentials');
    });

    it('1.9: Deep link payload routing: payload priority and conflict resolution', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);
      const handler = (mockListenerMap.get('pushNotificationActionPerformed') || [])[0];

      // When offer_id AND booking_id are both present: offer_id takes precedence
      handler({
        actionId: 'tap',
        notification: { data: { offer_id: 'off-high-priority', booking_id: 'book-low-priority' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/offers/off-high-priority');

      // When booking_id AND job_id are both present: booking_id takes precedence
      handler({
        actionId: 'tap',
        notification: { data: { booking_id: 'book-priority', job_id: 'job-secondary' } },
      });
      expect(router.push).toHaveBeenLastCalledWith('/jobs/book-priority');
    });

    it('1.9b: Deep link reads offer_id from the notification-dispatch `payload` JSON string', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);
      const handler = (mockListenerMap.get('pushNotificationActionPerformed') || [])[0];

      // Real shape sent by supabase/functions/notification-dispatch for offer.new
      handler({
        actionId: 'tap',
        notification: {
          data: {
            type: 'offer.new',
            booking_id: 'book-1',
            payload: JSON.stringify({ booking_id: 'book-1', offer_id: 'off-1' }),
          },
        },
      });
      expect(router.push).toHaveBeenLastCalledWith('/offers/off-1');

      // Malformed payload falls back to top-level keys
      handler({ actionId: 'tap', notification: { data: { payload: '{bad', booking_id: 'book-2' } } });
      expect(router.push).toHaveBeenLastCalledWith('/jobs/book-2');
    });

    it('1.10a: Deep link payload routing: malformed notification objects, empty fields, and null data do not crash', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);
      const handler = (mockListenerMap.get('pushNotificationActionPerformed') || [])[0];

      const malformedActionObjects = [
        {},
        { actionId: 'tap' },
        { actionId: 'tap', notification: null },
        { actionId: 'tap', notification: undefined },
        { actionId: 'tap', notification: { data: null } },
        { actionId: 'tap', notification: { data: {} } },
        { actionId: 'tap', notification: { data: { offer_id: '' } } },
        { actionId: 'tap', notification: { data: { booking_id: '' } } },
        { actionId: 'tap', notification: { data: { url: '' } } },
      ];

      for (const payload of malformedActionObjects) {
        router.push.mockClear();
        expect(() => handler(payload as any)).not.toThrow();
        // If no valid target is present, router.push must not be called with an invalid route
        expect(router.push).not.toHaveBeenCalled();
      }
    });

    it('1.10b: Deep link payload routing: completely null or undefined action parameter', async () => {
      const router = { push: vi.fn() };
      await registerNativePushNotifications(router);
      const handler = (mockListenerMap.get('pushNotificationActionPerformed') || [])[0];

      // action?.notification?.data: a raw/unmarshaled null bridge event is a no-op.
      expect(() => handler(null as any)).not.toThrow();
      expect(() => handler(undefined as any)).not.toThrow();
      expect(router.push).not.toHaveBeenCalled();
    });

    it('1.11: Foreground notification handler: triggers heavy haptic and callback on lead broadcast', async () => {
      const router = { push: vi.fn() };
      const onLead = vi.fn();
      await registerNativePushNotifications(router, onLead);

      const receivedHandlers = mockListenerMap.get('pushNotificationReceived') || [];
      expect(receivedHandlers.length).toBe(1);
      const handler = receivedHandlers[0];

      // Case A: type is LEAD_BROADCAST with offer_id
      handler({
        data: { type: 'LEAD_BROADCAST', offer_id: 'off-urgent-01' },
      });
      expect(mockHapticsHistory).toContainEqual({
        method: 'impact',
        options: { style: 'HEAVY' },
      });
      expect(onLead).toHaveBeenCalledWith('off-urgent-01');

      // Case B: offer_id present without type
      mockHapticsHistory = [];
      onLead.mockClear();
      handler({
        data: { offer_id: 'off-urgent-02' },
      });
      expect(mockHapticsHistory).toContainEqual({
        method: 'impact',
        options: { style: 'HEAVY' },
      });
      expect(onLead).toHaveBeenCalledWith('off-urgent-02');

      // Case C: Notification with null/empty data does not throw
      expect(() => handler({ data: null })).not.toThrow();
      expect(() => handler({})).not.toThrow();
    });

    it('1.12: Unregister push notifications removes listeners and calls backend DELETE', async () => {
      await unregisterNativePushNotifications('token-to-delete-123');

      expect(mockFetchCalls).toHaveLength(1);
      expect(mockFetchCalls[0].url).toBe('/api/fcm-token');
      expect(mockFetchCalls[0].options.method).toBe('DELETE');
      const body = JSON.parse(mockFetchCalls[0].options.body);
      expect(body.token).toBe('token-to-delete-123');
      expect(mockListenerMap.size).toBe(0);
    });
  });

  // ==========================================================================
  // CHALLENGE 2: Hardware Back Button
  // ==========================================================================
  describe('Challenge 2: Hardware Back Button', () => {
    it('2.1: Sub-routes navigate backward via router.back() and do not exit app', () => {
      const testSubRoutes = [
        '/jobs/book-7761',
        '/jobs/book-7761/verify',
        '/profile/settings',
        '/schedule',
        '/leads/active',
        '/jobs/123/documents/kyc',
      ];

      for (const subRoute of testSubRoutes) {
        mockAppExitCalled = false;
        mockAppListeners.clear();

        // Set current window path
        window.history.pushState({}, '', subRoute);
        expect(window.location.pathname).toBe(subRoute);

        const router = { back: vi.fn() };
        const cleanup = setupHardwareBackButton(router);

        const listeners = mockAppListeners.get('backButton') || [];
        expect(listeners.length).toBe(1);

        // Fire back button event
        listeners[0]({ canGoBack: true });

        expect(router.back).toHaveBeenCalledTimes(1);
        expect(mockAppExitCalled).toBe(false);

        cleanup();
      }
    });

    it('2.2: Root dashboard (/ or /dashboard) triggers App.exitApp() directly under default options', () => {
      const rootRoutes = ['/', '/dashboard', ''];

      for (const rootRoute of rootRoutes) {
        mockAppExitCalled = false;
        mockAppListeners.clear();

        window.history.pushState({}, '', rootRoute || '/');
        const router = { back: vi.fn() };
        const cleanup = setupHardwareBackButton(router);

        const listeners = mockAppListeners.get('backButton') || [];
        expect(listeners.length).toBe(1);

        listeners[0]({ canGoBack: false });

        expect(router.back).not.toHaveBeenCalled();
        expect(mockAppExitCalled).toBe(true);

        cleanup();
      }
    });

    it('2.3: Double-tap to exit: first press prompts, second press within 2000ms exits', () => {
      window.history.pushState({}, '', '/dashboard');
      const router = { back: vi.fn() };
      const onExitPrompt = vi.fn();

      const cleanup = setupHardwareBackButton(router, {
        doubleTapToExit: true,
        onExitPrompt,
      });

      const listener = (mockAppListeners.get('backButton') || [])[0];

      // Press 1: Prompts user ("Press back again to exit")
      listener({ canGoBack: false });
      expect(onExitPrompt).toHaveBeenCalledTimes(1);
      expect(mockAppExitCalled).toBe(false);

      // Press 2 within 500ms: Exits app
      listener({ canGoBack: false });
      expect(mockAppExitCalled).toBe(true);

      cleanup();
    });

    it('2.4: Double-tap to exit: second press after > 2000ms resets window and prompts again', () => {
      window.history.pushState({}, '', '/');
      const router = { back: vi.fn() };
      const onExitPrompt = vi.fn();

      let simulatedTime = 1_000_000;
      vi.spyOn(Date, 'now').mockImplementation(() => simulatedTime);

      const cleanup = setupHardwareBackButton(router, {
        doubleTapToExit: true,
        onExitPrompt,
      });

      const listener = (mockAppListeners.get('backButton') || [])[0];

      // Press 1 at t=1,000,000
      listener({ canGoBack: false });
      expect(onExitPrompt).toHaveBeenCalledTimes(1);
      expect(mockAppExitCalled).toBe(false);

      // Advance time by 2500ms (window expired)
      simulatedTime += 2500;

      // Press 2 at t=1,002,500: Should NOT exit, should prompt again
      listener({ canGoBack: false });
      expect(onExitPrompt).toHaveBeenCalledTimes(2);
      expect(mockAppExitCalled).toBe(false);

      // Press 3 at t=1,003,000 (500ms after Press 2): Should exit
      simulatedTime += 500;
      listener({ canGoBack: false });
      expect(mockAppExitCalled).toBe(true);

      cleanup();
    });

    it('2.5: Rapid firing resilience: survives 100 rapid back button burst events without crashing', () => {
      window.history.pushState({}, '', '/jobs/xyz/verify');
      const router = { back: vi.fn() };

      const cleanup = setupHardwareBackButton(router);
      const listener = (mockAppListeners.get('backButton') || [])[0];

      // Rapidly burst 100 events in a tight synchronous loop
      for (let i = 0; i < 100; i++) {
        expect(() => listener({ canGoBack: true })).not.toThrow();
      }

      expect(router.back).toHaveBeenCalledTimes(100);
      expect(mockAppExitCalled).toBe(false);

      cleanup();
    });

    it('2.6: Teardown cleanly removes back button listener', async () => {
      window.history.pushState({}, '', '/jobs/xyz');
      const router = { back: vi.fn() };

      const cleanup = setupHardwareBackButton(router);
      expect(mockAppListeners.get('backButton')?.length).toBe(1);

      cleanup();

      // Give microtask queue time for promise resolution
      await new Promise((r) => setTimeout(r, 10));

      const remaining = mockAppListeners.get('backButton') || [];
      expect(remaining.length).toBe(0);
    });

    it('2.7: setupAppLifecycleListeners attaches and detaches pause/resume listeners', async () => {
      const onPause = vi.fn();
      const onResume = vi.fn();

      const cleanup = setupAppLifecycleListeners({ onPause, onResume });

      expect(mockAppListeners.get('pause')?.length).toBe(1);
      expect(mockAppListeners.get('resume')?.length).toBe(1);

      mockAppListeners.get('pause')![0]();
      expect(onPause).toHaveBeenCalledTimes(1);

      mockAppListeners.get('resume')![0]();
      expect(onResume).toHaveBeenCalledTimes(1);

      cleanup();
      await new Promise((r) => setTimeout(r, 10));

      expect(mockAppListeners.get('pause')?.length).toBe(0);
      expect(mockAppListeners.get('resume')?.length).toBe(0);
    });
  });

  // ==========================================================================
  // CHALLENGE 3: Haptics Feedback & Web Fallback
  // ==========================================================================
  describe('Challenge 3: Haptics Feedback & Web Fallback', () => {
    it('3.1: Maps all 6 tactical styles and notification types to native Capacitor plugin', async () => {
      const styles: Array<'light' | 'medium' | 'heavy'> = ['light', 'medium', 'heavy'];
      for (const s of styles) {
        mockHapticsHistory = [];
        await triggerHapticFeedback(s);
        expect(mockHapticsHistory).toHaveLength(1);
        expect(mockHapticsHistory[0].method).toBe('impact');
        expect(mockHapticsHistory[0].options.style.toUpperCase()).toBe(s.toUpperCase());
      }

      const notifications: Array<'success' | 'warning' | 'error'> = ['success', 'warning', 'error'];
      for (const n of notifications) {
        mockHapticsHistory = [];
        await triggerHapticFeedback(n);
        expect(mockHapticsHistory).toHaveLength(1);
        expect(mockHapticsHistory[0].method).toBe('notification');
        expect(mockHapticsHistory[0].options.type.toUpperCase()).toBe(n.toUpperCase());
      }
    });

    it('3.2: Falls back gracefully to navigator.vibrate with tactical patterns on non-native environments', async () => {
      mockIsNative = false;

      // Light -> 10ms
      await triggerHapticFeedback('light');
      expect(mockVibrateHistory).toContain(10);

      // Medium -> 25ms
      await triggerHapticFeedback('medium');
      expect(mockVibrateHistory).toContain(25);

      // Heavy -> 50ms
      await triggerHapticFeedback('heavy');
      expect(mockVibrateHistory).toContain(50);

      // Success -> [15, 40, 20]
      await triggerHapticFeedback('success');
      expect(mockVibrateHistory).toContainEqual([15, 40, 20]);

      // Warning -> [30, 50, 30]
      await triggerHapticFeedback('warning');
      expect(mockVibrateHistory).toContainEqual([30, 50, 30]);

      // Error -> [50, 50, 50, 50, 50]
      await triggerHapticFeedback('error');
      expect(mockVibrateHistory).toContainEqual([50, 50, 50, 50, 50]);
    });

    it('3.3: buzz() executes native vibrate or falls back to navigator.vibrate', () => {
      // Native buzz
      mockIsNative = true;
      buzz(30);
      expect(mockHapticsHistory).toContainEqual({
        method: 'vibrate',
        options: { duration: 30 },
      });

      // Web buzz fallback
      mockIsNative = false;
      buzz(45);
      expect(mockVibrateHistory).toContain(45);
    });

    it('3.4: Hardware failure resilience: handles unexpected motor driver crashes without unhandled rejections', async () => {
      mockIsNative = true;
      mockHapticsShouldThrow = true;

      // Must not throw or crash calling code
      let errorThrown = false;
      try {
        await triggerHapticFeedback('heavy');
        await triggerHapticFeedback('error');
      } catch {
        errorThrown = true;
      }

      expect(errorThrown).toBe(false);
    });
  });
});
