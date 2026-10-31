'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isNativePlatform, registerNativePushNotifications } from '@urban-assist/native';

// Capacitor listeners are app-global and never removed here, so register once per
// page load: a remount (or StrictMode's double effect) would stack duplicates.
let nativePushStarted = false;

/**
 * Re-registers this browser or native APK for push notifications.
 *
 * In native Capacitor APK (Android): initializes high-priority 'job_offers' channel,
 * attaches listeners for FCM tokens and notification taps, and registers.
 * Foreground pushes only buzz; they never navigate, so a provider mid-job
 * doesn't lose an unsaved form to an incoming offer.
 *
 * In web browser: only re-registers when permission was already granted on a previous,
 * deliberate opt-in in settings.
 */
export function PushRegistrar() {
  const router = useRouter();

  useEffect(() => {
    if (isNativePlatform()) {
      if (nativePushStarted) return;
      nativePushStarted = true;
      void registerNativePushNotifications(router);
      return;
    }

    // Web Fallback: Existing service worker push subscription
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    import('@urban-assist/integrations/firebase/push-client')
      .then((m) => m.registerForPush())
      .catch(() => {});
  }, [router]);

  return null;
}
