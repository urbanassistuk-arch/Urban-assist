'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isNativePlatform, registerNativePushNotifications } from '@urban-assist/native';
import { BOOKING_UPDATES_CHANNEL, nativePushEnabled, resolveCustomerPushRoute } from '../../lib/native-shell';

// Capacitor listeners are app-global and never removed here, so register once per
// page load: a remount (or StrictMode's double effect) would stack duplicates.
let nativePushStarted = false;

/**
 * Re-registers this browser for web push — only when permission was already
 * granted on a previous, deliberate opt-in.
 *
 * It used to call registerForPush() on mount, which fires the browser's
 * permission prompt with no user gesture: Safari and Firefox refuse it outright,
 * and Chrome shows a modal the provider never asked for, the most reliable way
 * to get "Block" clicked forever. The opt-in now lives on an explicit control in
 * settings; this component only keeps an existing subscription alive (tokens
 * rotate, and a stale token means missed job offers).
 *
 * Native Capacitor shell: the WebView has no Push API, so web push is skipped.
 * Native FCM registers only when NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH is on (see
 * nativePushEnabled). Tray taps deep-link; foreground pushes never navigate,
 * so an incoming push can't interrupt checkout.
 */
export function PushRegistrar() {
  const router = useRouter();

  useEffect(() => {
    if (isNativePlatform()) {
      if (!nativePushEnabled() || nativePushStarted) return;
      nativePushStarted = true;
      void registerNativePushNotifications(router, undefined, {
        resolveRoute: resolveCustomerPushRoute,
        channel: BOOKING_UPDATES_CHANNEL,
      });
      return;
    }

    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    import('@urban-assist/integrations/firebase/push-client')
      .then((m) => m.registerForPush())
      .catch(() => {});
  }, [router]);
  return null;
}
