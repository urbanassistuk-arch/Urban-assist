/**
 * packages/native/src/haptics.ts (@urban-assist/native)
 *
 * Feature F11: Native Haptic Feedback Bridge
 * Provides tactical feedback mapped to the Urban Company 6-stage booking lifecycle:
 * - Lead Arrival: Heavy tactile alert
 * - Lead Accept: Medium tactical confirmation
 * - Doorstep Arrival Verified: Success pattern
 * - Start OTP Verified: Success pattern
 * - Job Completion: Success pattern
 * - Cancellation / Error: Error pattern
 */

import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export type HapticFeedbackType = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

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
 * Triggers native haptic feedback based on tactical style or notification type.
 * Falls back gracefully to standard browser navigator.vibrate() where available.
 */
export async function triggerHapticFeedback(type: HapticFeedbackType): Promise<void> {
  if (isNativePlatform()) {
    try {
      switch (type) {
        case 'light':
          await Haptics.impact({ style: ImpactStyle.Light });
          break;
        case 'medium':
          await Haptics.impact({ style: ImpactStyle.Medium });
          break;
        case 'heavy':
          await Haptics.impact({ style: ImpactStyle.Heavy });
          break;
        case 'success':
          await Haptics.notification({ type: NotificationType.Success });
          break;
        case 'warning':
          await Haptics.notification({ type: NotificationType.Warning });
          break;
        case 'error':
          await Haptics.notification({ type: NotificationType.Error });
          break;
      }
      return;
    } catch (err) {
      console.warn('[NativeHaptics] Capacitor haptics call failed:', err);
    }
  }

  // Progressive enhancement: Browser vibration fallback
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      switch (type) {
        case 'light':
          navigator.vibrate(10);
          break;
        case 'medium':
          navigator.vibrate(25);
          break;
        case 'heavy':
          navigator.vibrate(50);
          break;
        case 'success':
          navigator.vibrate([15, 40, 20]);
          break;
        case 'warning':
          navigator.vibrate([30, 50, 30]);
          break;
        case 'error':
          navigator.vibrate([50, 50, 50, 50, 50]);
          break;
      }
    } catch {
      // Ignore vibration permissions or hardware refusal
    }
  }
}

/**
 * Short confirmation buzz.
 * Backward compatible with existing apps/provider/lib/haptics.ts signature.
 */
export function buzz(ms: number = 10): void {
  if (isNativePlatform()) {
    Haptics.vibrate({ duration: ms }).catch(() => {});
    return;
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore web vibration refusal
    }
  }
}
