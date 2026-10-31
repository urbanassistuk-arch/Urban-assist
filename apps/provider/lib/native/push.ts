/**
 * apps/provider/lib/native/push.ts
 *
 * Feature F10: Native Push Notifications Lead Dispatch Bridge
 * High-priority FCM lead broadcasts, Android notification channels,
 * and deep link routing to /offers/[id] and /jobs/[id].
 */

import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type Token,
  type RegistrationError,
} from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { triggerHapticFeedback } from './haptics';

export const JOB_OFFERS_CHANNEL_ID = 'job_offers';

/**
 * notification-dispatch sends data = { type, payload: JSON string, booking_id? };
 * offer_id only exists inside `payload`. Flatten it so top-level keys still win.
 */
function pushData(raw: any): Record<string, any> {
  const data = raw && typeof raw === 'object' ? raw : {};
  try {
    const inner = typeof data.payload === 'string' ? JSON.parse(data.payload) : null;
    return inner && typeof inner === 'object' ? { ...inner, ...data } : data;
  } catch {
    return data;
  }
}

/**
 * Returns true if running inside a native Capacitor mobile container.
 */
export function isNativePlatform(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Creates the high-priority Android Notification Channel for lead dispatches.
 * Android 8.0+ (API level 26+) requires notification channels for alerts.
 */
export async function createJobOffersChannel(): Promise<void> {
  if (!isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

  try {
    await PushNotifications.createChannel({
      id: JOB_OFFERS_CHANNEL_ID,
      name: 'New Job Leads',
      description: 'High-priority job offers and lead broadcasts',
      importance: 4, // High importance (makes alert sound and displays head-up banner)
      visibility: 1, // Public on lockscreen
      sound: 'res_custom_notification',
      vibration: true,
      lights: true,
      lightColor: '#FF6E42', // Urban Assist Ember accent brand color
    });
    console.log('[NativePush] Notification channel "job_offers" created successfully.');
  } catch (err) {
    console.warn('[NativePush] Failed to create notification channel:', err);
  }
}

/**
 * Checks and requests notification permissions.
 */
export async function checkAndRequestPushPermissions(): Promise<boolean> {
  if (!isNativePlatform()) return false;

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted') {
      perm = await PushNotifications.requestPermissions();
    }
    return perm.receive === 'granted';
  } catch (err) {
    console.warn('[NativePush] Permission request error:', err);
    return false;
  }
}

/**
 * Transmits the registered FCM device token to the backend.
 * Enforces <= 100 character device constraint to satisfy app/api/fcm-token/route.ts.
 */
export async function registerDeviceToken(tokenValue: string): Promise<boolean> {
  try {
    const rawDevice = typeof navigator !== 'undefined' ? navigator.userAgent : 'Android Native APK';
    // Strictly truncate to <= 90 characters to safely satisfy Zod schema z.string().max(100)
    const deviceString = `Android APK (${rawDevice.slice(0, 65)})`;

    const res = await fetch('/api/fcm-token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: tokenValue,
        device: deviceString,
      }),
    });

    if (!res.ok) {
      console.warn('[NativePush] /api/fcm-token registration returned status:', res.status);
      return false;
    }
    console.log('[NativePush] Token successfully registered with /api/fcm-token');
    return true;
  } catch (err) {
    console.error('[NativePush] Failed to register token with backend:', err);
    return false;
  }
}

/**
 * Registers native push notifications with listeners pre-attached before register().
 *
 * @param router Next.js App Router instance ({ push: (url: string) => void })
 * @param onLeadReceived Optional callback when foreground lead broadcast is received
 */
export async function registerNativePushNotifications(
  router: { push: (url: string) => void },
  onLeadReceived?: (offerId: string) => void
): Promise<void> {
  if (!isNativePlatform()) return;

  try {
    const granted = await checkAndRequestPushPermissions();
    if (!granted) {
      console.warn('[NativePush] Push notification permissions denied');
      return;
    }

    // 1. Initialize Android high-priority channel
    await createJobOffersChannel();

    // 2. Attach ALL listeners BEFORE calling PushNotifications.register()
    // Guarantees no tokens or payloads dropped on cold launches

    await PushNotifications.addListener('registration', async (token: Token) => {
      console.log('[NativePush] FCM Registration successful. Token:', token.value.slice(0, 15) + '...');
      await registerDeviceToken(token.value);
    });

    await PushNotifications.addListener('registrationError', (error: RegistrationError) => {
      console.error('[NativePush] FCM Registration error:', error.error);
    });

    // Foreground incoming notification handler
    await PushNotifications.addListener('pushNotificationReceived', (notification: PushNotificationSchema) => {
      console.log('[NativePush] Foreground push notification received:', notification);
      
      const data = pushData(notification?.data);
      const offerId = data.offer_id;

      if (data.type === 'LEAD_BROADCAST' || data.type === 'offer.new' || offerId) {
        // Trigger high-urgency tactile alert
        void triggerHapticFeedback('heavy');
        if (onLeadReceived && offerId) {
          onLeadReceived(offerId);
        }
      }
    });

    // System tray / lockscreen tap action handler
    await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
      console.log('[NativePush] Notification action performed:', action);
      const data = pushData(action?.notification?.data);

      if (data.offer_id) {
        router.push(`/offers/${data.offer_id}`);
      } else if (data.booking_id) {
        router.push(`/jobs/${data.booking_id}`);
      } else if (data.job_id) {
        router.push(`/jobs/${data.job_id}`);
      } else if (data.url) {
        router.push(data.url);
      }
    });

    // 3. Register with native platform FCM
    await PushNotifications.register();
  } catch (error) {
    console.error('[NativePush] Error initializing native push notifications:', error);
  }
}

/**
 * Unregisters the device from native push notifications and drops backend token.
 */
export async function unregisterNativePushNotifications(tokenValue?: string): Promise<void> {
  if (!isNativePlatform()) return;

  try {
    if (tokenValue) {
      await fetch('/api/fcm-token', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: tokenValue }),
      });
    }
    await PushNotifications.removeAllListeners();
    await PushNotifications.unregister();
  } catch (err) {
    console.warn('[NativePush] Failed to unregister push notifications:', err);
  }
}
