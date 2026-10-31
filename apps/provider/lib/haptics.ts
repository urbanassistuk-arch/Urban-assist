/**
 * Short confirmation buzz. Progressive — uses native Capacitor haptics in APK
 * and silently falls back to navigator.vibrate where available.
 */
export { buzz, triggerHapticFeedback, type HapticFeedbackType } from '@urban-assist/native';
