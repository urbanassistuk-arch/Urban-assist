/**
 * Client half of the service worker's saved field pages (public/sw.js).
 */

/** Wipe every saved page (customer PII) — call before signing out. */
export function purgeSavedPages(): void {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'purge-pages' });
  } catch {
    /* no service worker: nothing saved */
  }
}

/**
 * Ask the service worker whether THIS document was served from a saved copy.
 * Resolves to the copy's epoch-ms timestamp, or null (fresh page / no SW).
 */
export function savedCopyTimestamp(timeoutMs = 1500): Promise<number | null> {
  const controller = typeof navigator !== 'undefined' ? navigator.serviceWorker?.controller : null;
  if (!controller || typeof MessageChannel === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), timeoutMs);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      const at = Number((event.data as { cachedAt?: unknown } | null)?.cachedAt);
      resolve(Number.isFinite(at) && at > 0 ? at : null);
    };
    controller.postMessage({ type: 'cache-status' }, [channel.port2]);
  });
}
