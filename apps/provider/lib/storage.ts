/**
 * apps/provider/lib/storage.ts
 * Centralized persistent storage coordinator for IndexedDB and Outbox.
 */

export class OutboxUnavailableError extends Error {
  constructor() {
    super("Can't save offline on this device");
    this.name = 'OutboxUnavailableError';
  }
}

export const STORAGE_KEYS = {
  OUTBOX_INDEX: 'outbox:index',
  DEAD_INDEX: 'outbox:dead:index',
  outboxEntry: (id: string) => (id.startsWith('outbox:') ? id : `outbox:entry:${id}`),
  outboxPhoto: (id: string) => `outbox:photo:${id}`,
  deadEntry: (id: string) => `outbox:dead:entry:${id}`,
  deadPhoto: (id: string) => `outbox:dead:photo:${id}`,
  jobSnapshot: (id: string) => `snapshot:job:${id}`,
  snapshotIndex: 'snapshot:index',
} as const;

export function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

export async function initStorage(): Promise<{ persisted: boolean; available: boolean }> {
  if (!hasIndexedDB()) return { persisted: false, available: false };
  let persisted = false;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }
  return { persisted, available: true };
}
