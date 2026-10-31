/**
 * packages/native/src/app-lifecycle.ts (@urban-assist/native)
 *
 * Feature F12: Android Hardware Back Button Lifecycle Bridge
 * Intercepts physical back button on Android devices:
 * - Navigates backward in Next.js router history when in sub-routes (/jobs/[id], /schedule, etc.)
 * - Exits the application via App.exitApp() on the root dashboard (/ or /dashboard)
 */

import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';

export interface BackButtonRouter {
  back: () => void;
  push?: (url: string) => void;
}

export interface BackButtonOptions {
  onExitPrompt?: () => void;
  doubleTapToExit?: boolean;
}

/**
 * Sets up the Android hardware back button interceptor.
 * Returns a teardown cleanup function.
 */
export function setupHardwareBackButton(
  router: BackButtonRouter,
  options?: BackButtonOptions
): () => void {
  if (typeof Capacitor === 'undefined' || !Capacitor.isNativePlatform()) {
    return () => {};
  }

  let handlePromise: Promise<PluginListenerHandle> | null = null;
  let lastRootBackPress = 0;
  const DOUBLE_PRESS_WINDOW_MS = 2000;

  handlePromise = App.addListener('backButton', () => {
    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';

    // If inside a sub-screen, traverse backward in client router history
    if (currentPath !== '/' && currentPath !== '/dashboard' && currentPath !== '') {
      router.back();
      return;
    }

    // On root dashboard: check double-tap option or exit directly
    if (options?.doubleTapToExit) {
      const now = Date.now();
      if (now - lastRootBackPress < DOUBLE_PRESS_WINDOW_MS) {
        App.exitApp();
      } else {
        lastRootBackPress = now;
        if (options.onExitPrompt) {
          options.onExitPrompt();
        }
      }
    } else {
      App.exitApp();
    }
  });

  return () => {
    handlePromise?.then((h) => h.remove()).catch(() => {});
  };
}

/**
 * Registers listeners for application pause and resume lifecycle events.
 */
export function setupAppLifecycleListeners(callbacks: {
  onPause?: () => void;
  onResume?: () => void;
}): () => void {
  if (typeof Capacitor === 'undefined' || !Capacitor.isNativePlatform()) {
    return () => {};
  }

  const handles: Promise<PluginListenerHandle>[] = [];

  if (callbacks.onPause) {
    handles.push(App.addListener('pause', callbacks.onPause));
  }
  if (callbacks.onResume) {
    handles.push(App.addListener('resume', callbacks.onResume));
  }

  return () => {
    for (const h of handles) {
      h.then((handle) => handle.remove()).catch(() => {});
    }
  };
}
