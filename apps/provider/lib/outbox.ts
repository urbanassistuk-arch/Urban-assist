/**
 * Offline outbox for job events (PR6, docs/PLAN-provider-field-2026-09-07.md).
 *
 * When a status transition or a completion report fails on the network, the
 * job screen enqueues it here instead of dropping it. `OutboxReplayer` replays
 * the queue on mount, on `online`, and when the tab becomes visible.
 *
 * Storage is one IndexedDB key per entry (`outbox:entry:<id>`) plus a small
 * index (`outbox:index`). Photo blobs live under their own key
 * (`outbox:photo:<id>`), so a replay never rewrites megabytes just to update
 * bookkeeping. The index is ordered: FIFO **per booking** is a correctness
 * property, not a preference.
 *
 * Nothing is ever deleted on a replay failure:
 *  - 2xx / duplicate                   -> applied, entry removed
 *  - network, 408, 429, 5xx            -> kept, exponential backoff + jitter
 *  - 401                               -> whole queue paused, entry kept
 *  - a terminal 4xx (bad start code)   -> moved to the dead-letter store, and
 *                                         every later entry for that booking is
 *                                         held until it is re-queued/dismissed
 *
 * `store` is injectable so replay logic is unit-tested without IndexedDB.
 */
import { del, get, set } from 'idb-keyval';
import type { LocationEvidence } from './native/geolocation';
import { hasIndexedDB, initStorage, OutboxUnavailableError, STORAGE_KEYS } from './storage';

export { hasIndexedDB, OutboxUnavailableError, STORAGE_KEYS };

export type StatusEntry = {
  id: string; // = client_event_id sent to the server
  kind: 'status';
  booking_id: string;
  status: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled';
  start_code?: string;
  cancellation_reason?: string;
  /** GPS evidence captured at swipe time (P3), sent with the replay. */
  location?: LocationEvidence;
  occurred_at: string;
  created_at: string;
};

export type CompleteEntry = {
  id: string;
  kind: 'complete';
  booking_id: string;
  notes: string;
  photo?: Blob;
  photo_name?: string;
  occurred_at: string;
  created_at: string;
};

/** Cash collected on a job whose confirmation could not be sent. */
export type CashEntry = {
  id: string;
  kind: 'cash';
  booking_id: string;
  occurred_at: string;
  created_at: string;
};

/**
 * Proof-of-work photo sent after its completion (P4): the completion report is
 * tiny JSON and goes first, the photo follows when the link allows.
 */
export type PhotoEntry = {
  id: string; // = client_event_id; also names the stored object
  kind: 'photo';
  booking_id: string;
  photo?: Blob;
  photo_name?: string;
  occurred_at: string;
  created_at: string;
};

export type OutboxEntry = StatusEntry | CompleteEntry | CashEntry | PhotoEntry;

/** Entries whose blob lives under its own key. */
type BlobEntry = CompleteEntry | PhotoEntry;
function carriesBlob(entry: { kind: string }): entry is BlobEntry {
  return entry.kind === 'complete' || entry.kind === 'photo';
}

/** The JSON half of an entry; a completion photo is stored separately. */
export type StoredEntry =
  | StatusEntry
  | Omit<CompleteEntry, 'photo'>
  | CashEntry
  | Omit<PhotoEntry, 'photo'>;

/**
 * The small index row the banner and the job screen read. It deliberately
 * carries no photo and no notes: listing the queue must stay cheap.
 */
export type OutboxMeta = {
  id: string;
  booking_id: string;
  kind: 'status' | 'complete' | 'cash' | 'photo';
  /** Target status (`completed` for a completion report or cash entry). */
  status: string;
  created_at: string;
  attempts: number;
  next_attempt_at: number | null;
  last_error: string | null;
};

export type SendResult =
  | 'applied'
  | 'duplicate'
  | { kind: 'retry'; error?: string; retryAfterMs?: number }
  | { kind: 'auth' }
  | { kind: 'needs_attention'; error: string };

export type ReplayReport = {
  applied: string[]; // booking ids whose queue advanced
  needsAttention: { booking_id: string; entry_id: string; error: string }[];
  authRequired: boolean;
  halted: boolean; // a retryable failure stopped at least one booking chain
  /** Epoch ms of the earliest scheduled retry, when one was parked. */
  retryAt: number | null;
  /** Longest time (ms) an entry applied in this pass had waited on the device. */
  maxAppliedAgeMs: number;
  /** Entries the server had already applied (lost-response replays). */
  duplicates: number;
};

/** Minimal key/value port so replays are testable without IndexedDB. */
export interface OutboxStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
}

const INDEX_KEY = 'outbox:index';
const DEAD_INDEX_KEY = 'outbox:dead:index';
const ENTRY_PREFIX = 'outbox:entry:';
const PHOTO_PREFIX = 'outbox:photo:';
const DEAD_ENTRY_PREFIX = 'outbox:dead:entry:';
const DEAD_PHOTO_PREFIX = 'outbox:dead:photo:';

/** Fired on the window after every change so the banner can show a count. */
export const OUTBOX_CHANGED = 'outbox:changed';
/** Fired per booking whose queued events were applied by a replay. */
export const OUTBOX_APPLIED = 'outbox:applied';
/** Fired when an entry moves to the dead-letter store (needs attention). */
export const OUTBOX_DEAD = 'outbox:dead';
/** Fired when a replay needs the provider to sign in again. */
export const OUTBOX_AUTH_REQUIRED = 'outbox:auth-required';
/** Fired when a dead entry is re-queued and should be attempted immediately. */
export const OUTBOX_RETRY = 'outbox:retry';
/** Back-compat alias: the job screen used to listen for "rejected". */
export const OUTBOX_REJECTED = OUTBOX_DEAD;

export const idbStore: OutboxStore = {
  async get<T>(key: string) {
    if (!hasIndexedDB()) return undefined;
    try {
      return await get<T>(key);
    } catch {
      return undefined;
    }
  },
  async set(key, value) {
    if (!hasIndexedDB()) throw new OutboxUnavailableError();
    try {
      await set(key, value);
    } catch {
      throw new OutboxUnavailableError();
    }
  },
  async del(key) {
    if (!hasIndexedDB()) return;
    try {
      await del(key);
    } catch {
      /* best effort: a stale key is harmless, a failed delete is not fatal */
    }
  },
};

function entryKey(id: string): string {
  if (id.startsWith('outbox:entry:')) return id;
  if (id.startsWith('outbox:')) return id;
  return `${ENTRY_PREFIX}${id}`;
}
function photoKey(id: string): string {
  if (id.startsWith('outbox:photo:')) return id;
  return `${PHOTO_PREFIX}${id}`;
}
function deadEntryKey(id: string): string {
  if (id.startsWith('outbox:dead:entry:')) return id;
  if (id.startsWith('outbox:dead:')) return id;
  return `${DEAD_ENTRY_PREFIX}${id}`;
}
function deadPhotoKey(id: string): string {
  if (id.startsWith('outbox:dead:photo:')) return id;
  return `${DEAD_PHOTO_PREFIX}${id}`;
}

function metaFor(
  entry: OutboxEntry,
  attempts = 0,
  nextAttemptAt: number | null = null,
  lastError: string | null = null,
): OutboxMeta {
  return {
    id: entry.id,
    booking_id: entry.booking_id,
    kind: entry.kind,
    status: entry.kind === 'status' ? entry.status : 'completed',
    created_at: entry.created_at,
    attempts,
    next_attempt_at: nextAttemptAt,
    last_error: lastError,
  };
}

function stripPhoto(entry: OutboxEntry): StoredEntry {
  if (!carriesBlob(entry)) return { ...entry };
  const rest = { ...entry };
  delete rest.photo;
  return rest;
}

function attachPhoto(entry: StoredEntry, photo: Blob | undefined): OutboxEntry {
  if (!carriesBlob(entry) || !photo) return entry as OutboxEntry;
  return { ...entry, photo } as OutboxEntry;
}

/** In-memory store for unit/component tests. */
export function memoryStore(initial: OutboxEntry[] = []): OutboxStore {
  const map = new Map<string, unknown>();
  map.set(INDEX_KEY, initial.map((entry) => metaFor(entry)));
  for (const entry of initial) {
    map.set(entryKey(entry.id), stripPhoto(entry));
    if (carriesBlob(entry) && entry.photo) map.set(photoKey(entry.id), entry.photo);
  }
  return {
    async get<T>(key: string) {
      return map.get(key) as T | undefined;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async del(key) {
      map.delete(key);
    },
  };
}

function emit(name: string, detail?: unknown) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** Ask for persistent storage once per session. Failure is non-fatal. */
let persistRequested = false;
function requestPersistentStorage() {
  if (persistRequested) return;
  persistRequested = true;
  void initStorage().catch(() => undefined);
}

/**
 * Jittered exponential backoff for retryable failures. 5s, 10s, 20s … capped
 * at 5 minutes, +/- 20%. Exported so the replayer classifier tests can pin it.
 */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(5000 * 2 ** Math.max(0, attempts - 1), 5 * 60_000);
  const jitter = base * 0.2 * (random() * 2 - 1);
  return Math.max(1000, Math.round(base + jitter));
}

const STATUS_RANK: Record<string, number> = {
  pending_match: 0,
  unmatched: 0,
  assigned: 1,
  on_the_way: 2,
  arrived: 3,
  in_progress: 4,
  completed: 5,
};

/**
 * True when `current` is the target status or a later point in the lifecycle.
 * Used when a 400 says the transition no longer applies: if the server is
 * already past the target, the queued event did land after all.
 */
export function isAtOrPastStatus(current: string, target: string): boolean {
  if (current === target) return true;
  if (target === 'cancelled') return current === 'completed';
  return (STATUS_RANK[current] ?? -1) >= (STATUS_RANK[target] ?? Number.POSITIVE_INFINITY);
}

/** Pure response classifier — the table is unit-tested without fetch. */
export function classifyReply(input: {
  status: number;
  ok: boolean;
  body?: unknown;
  retryAfterMs?: number;
  serverStatus?: string | null;
  targetStatus?: string;
}): SendResult {
  const body = input.body as { duplicate?: unknown; error?: unknown } | undefined;
  if (input.ok) return body?.duplicate === true ? 'duplicate' : 'applied';

  const error = typeof body?.error === 'string' ? body.error : `http_${input.status}`;

  if (input.status === 401) return { kind: 'auth' };

  if (input.status === 408 || input.status === 429 || input.status >= 500) {
    return { kind: 'retry', error, retryAfterMs: input.retryAfterMs };
  }

  if (
    input.status === 400 &&
    error === 'invalid_status_transition' &&
    input.serverStatus &&
    input.targetStatus &&
    isAtOrPastStatus(input.serverStatus, input.targetStatus)
  ) {
    return 'applied';
  }

  return { kind: 'needs_attention', error };
}

export function createOutbox(store: OutboxStore = idbStore) {
  // Replays and enqueues serialise through this promise so a replay cannot
  // read the index while an enqueue is writing it.
  let chain: Promise<unknown> = Promise.resolve();
  const locked = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };

  const readIndex = async (): Promise<OutboxMeta[]> =>
    (await store.get<OutboxMeta[]>(INDEX_KEY)) ?? [];
  const readDeadIndex = async (): Promise<OutboxMeta[]> =>
    (await store.get<OutboxMeta[]>(DEAD_INDEX_KEY)) ?? [];

  async function loadEntry(meta: OutboxMeta): Promise<OutboxEntry | null> {
    let stored = await store.get<StoredEntry>(entryKey(meta.id));
    if (!stored && !meta.id.startsWith('outbox:')) {
      stored = await store.get<StoredEntry>(`outbox:${meta.id}`);
    }
    if (!stored) return null;
    const photo = carriesBlob(stored) ? await store.get<Blob>(photoKey(meta.id)) : undefined;
    return attachPhoto(stored, photo);
  }

  async function loadDeadEntry(meta: OutboxMeta): Promise<OutboxEntry | null> {
    let stored = await store.get<StoredEntry>(deadEntryKey(meta.id));
    if (!stored && !meta.id.startsWith('outbox:')) {
      stored = await store.get<StoredEntry>(`outbox:dead:${meta.id}`);
    }
    if (!stored) return null;
    const photo =
      carriesBlob(stored) ? await store.get<Blob>(deadPhotoKey(meta.id)) : undefined;
    return attachPhoto(stored, photo);
  }

  async function deleteEntryKeys(id: string) {
    await store.del(entryKey(id));
    if (!id.startsWith('outbox:')) {
      await store.del(`outbox:${id}`);
    }
    await store.del(photoKey(id));
  }

  async function moveToDead(meta: OutboxMeta, error: string) {
    const entry = await loadEntry(meta);
    if (entry) {
      await store.set(deadEntryKey(meta.id), stripPhoto(entry));
      if (carriesBlob(entry) && entry.photo) {
        await store.set(deadPhotoKey(meta.id), entry.photo);
      }
    }
    const dead = await readDeadIndex();
    if (!dead.some((item) => item.id === meta.id)) {
      dead.push({ ...meta, last_error: error, next_attempt_at: null });
      await store.set(DEAD_INDEX_KEY, dead);
    }
    await deleteEntryKeys(meta.id);
  }

  return {
    async enqueue(entry: OutboxEntry): Promise<void> {
      await locked(async () => {
        try {
          await store.set(entryKey(entry.id), stripPhoto(entry));
          if (carriesBlob(entry) && entry.photo) {
            await store.set(photoKey(entry.id), entry.photo);
          }
          const index = await readIndex();
          if (!index.some((meta) => meta.id === entry.id)) {
            index.push(metaFor(entry));
            await store.set(INDEX_KEY, index);
          }
        } catch (error) {
          // Leave no half-entry behind: the job screen will show the storage
          // error and the swipe is not reported as queued.
          await deleteEntryKeys(entry.id).catch(() => undefined);
          throw error instanceof OutboxUnavailableError ? error : new OutboxUnavailableError();
        }
        requestPersistentStorage();
      });
      emit(OUTBOX_CHANGED);
    },

    /** Cheap queue listing (no photos, no notes). */
    async list(): Promise<OutboxMeta[]> {
      return readIndex();
    },

    async listForBooking(bookingId: string): Promise<OutboxMeta[]> {
      return (await readIndex()).filter((meta) => meta.booking_id === bookingId);
    },

    async hasPending(bookingId: string): Promise<boolean> {
      return (await readIndex()).some((meta) => meta.booking_id === bookingId);
    },

    async get(id: string): Promise<OutboxEntry | null> {
      const meta = (await readIndex()).find((item) => item.id === id);
      return meta ? loadEntry(meta) : null;
    },

    async remove(id: string): Promise<void> {
      await locked(async () => {
        const index = (await readIndex()).filter((meta) => meta.id !== id);
        await store.set(INDEX_KEY, index);
        await deleteEntryKeys(id);
      });
      emit(OUTBOX_CHANGED);
    },

    /**
     * Send entries in order, one booking at a time. `send` is injected so the
     * queue never knows about fetch. A retryable failure stops that booking's
     * chain (later entries for it were chained on the state it failed to
     * reach) but leaves other bookings alone.
     */
    async replay(
      send: (entry: OutboxEntry) => Promise<SendResult>,
      options: { now?: number; random?: () => number } = {},
    ): Promise<ReplayReport> {
      const now = options.now ?? Date.now();
      const random = options.random ?? Math.random;
      const report: ReplayReport = {
        applied: [],
        needsAttention: [],
        authRequired: false,
        halted: false,
        retryAt: null,
        maxAppliedAgeMs: 0,
        duplicates: 0,
      };

      await locked(async () => {
        let index = await readIndex();
        if (index.length === 0) return;

        // A dead letter blocks every later entry for that booking: they were
        // chained on the transition that failed. Visible in the job screen
        // until the provider re-enters the code or discards the entry.
        // Photos never block: nothing later in a booking's chain depends on a
        // photo, so a stuck or stopped photo must not hold up (say) a cash
        // confirmation queued after it.
        const deadBookings = new Set(
          (await readDeadIndex()).filter((meta) => meta.kind !== 'photo').map((meta) => meta.booking_id),
        );
        const bookingIds = [...new Set(index.map((meta) => meta.booking_id))];

        for (const bookingId of bookingIds) {
          if (report.authRequired) break;
          if (deadBookings.has(bookingId)) continue;

          const own = index.filter((meta) => meta.booking_id === bookingId);
          for (const meta of own) {
            if (report.authRequired) break;
            if (meta.next_attempt_at !== null && meta.next_attempt_at > now) {
              report.halted = true;
              report.retryAt =
                report.retryAt === null ? meta.next_attempt_at : Math.min(report.retryAt, meta.next_attempt_at);
              if (meta.kind === 'photo') continue;
              break;
            }

            const entry = await loadEntry(meta);
            if (!entry) {
              // Index row without its payload (a torn write or a cleared
              // entry): drop the row, never invent an update.
              index = index.filter((item) => item.id !== meta.id);
              continue;
            }

            let result: SendResult;
            try {
              result = await send(entry);
            } catch {
              result = { kind: 'retry', error: 'send_failed' };
            }

            if (result === 'applied' || result === 'duplicate') {
              index = index.filter((item) => item.id !== meta.id);
              await store.set(INDEX_KEY, index);
              await deleteEntryKeys(meta.id);
              if (!report.applied.includes(bookingId)) report.applied.push(bookingId);
              if (result === 'duplicate') report.duplicates += 1;
              const age = now - Date.parse(meta.created_at);
              if (Number.isFinite(age)) report.maxAppliedAgeMs = Math.max(report.maxAppliedAgeMs, age);
              continue;
            }

            if (result.kind === 'retry') {
              const attempts = meta.attempts + 1;
              const delay = Math.max(
                result.retryAfterMs ?? 0,
                backoffDelay(attempts, random),
              );
              const nextAttemptAt = now + delay;
              const updated: OutboxMeta = {
                ...meta,
                attempts,
                next_attempt_at: nextAttemptAt,
                last_error: result.error ?? 'network',
              };
              index = index.map((item) => (item.id === meta.id ? updated : item));
              await store.set(INDEX_KEY, index);
              report.halted = true;
              report.retryAt =
                report.retryAt === null ? nextAttemptAt : Math.min(report.retryAt, nextAttemptAt);
              if (meta.kind === 'photo') continue;
              break;
            }

            if (result.kind === 'auth') {
              report.authRequired = true;
              report.halted = true;
              break;
            }

            // needs_attention: keep the entry, hold the chain, show it to the
            // provider. Nothing is deleted by a replay.
            index = index.filter((item) => item.id !== meta.id);
            await store.set(INDEX_KEY, index);
            await moveToDead(meta, result.error);
            report.needsAttention.push({
              booking_id: bookingId,
              entry_id: meta.id,
              error: result.error,
            });
            if (meta.kind === 'photo') continue;
            deadBookings.add(bookingId);
            break;
          }
        }

        await store.set(INDEX_KEY, index);
      });

      emit(OUTBOX_CHANGED);
      for (const bookingId of report.applied) emit(OUTBOX_APPLIED, { booking_id: bookingId });
      for (const item of report.needsAttention) emit(OUTBOX_DEAD, item);
      if (report.authRequired) emit(OUTBOX_AUTH_REQUIRED);
      return report;
    },

    async listDead(bookingId?: string): Promise<OutboxMeta[]> {
      const dead = await readDeadIndex();
      return bookingId ? dead.filter((meta) => meta.booking_id === bookingId) : dead;
    },

    /**
     * Move a dead letter back into the live queue, optionally patching the
     * start code the provider re-entered. The booking chain unblocks and the
     * replayer is asked to try immediately.
     */
    async requeueDead(id: string, patch: { start_code?: string } = {}): Promise<boolean> {
      let moved = false;
      await locked(async () => {
        const dead = await readDeadIndex();
        const meta = dead.find((item) => item.id === id);
        if (!meta) return;
        const entry = await loadDeadEntry(meta);
        if (!entry) return;

        const nextEntry: OutboxEntry =
          entry.kind === 'status' && patch.start_code != null
            ? { ...entry, start_code: patch.start_code }
            : entry;

        await store.set(entryKey(id), stripPhoto(nextEntry));
        if (carriesBlob(nextEntry) && nextEntry.photo) {
          await store.set(photoKey(id), nextEntry.photo);
        }

        const index = await readIndex();
        if (!index.some((item) => item.id === id)) {
          const requeuedMeta: OutboxMeta = {
            ...meta,
            attempts: 0,
            next_attempt_at: null,
            last_error: null,
          };
          const firstIndex = index.findIndex((item) => item.booking_id === meta.booking_id);
          if (firstIndex !== -1) {
            index.splice(firstIndex, 0, requeuedMeta);
          } else {
            index.push(requeuedMeta);
          }
          await store.set(INDEX_KEY, index);
        }

        await store.del(deadEntryKey(id));
        await store.del(deadPhotoKey(id));
        await store.set(
          DEAD_INDEX_KEY,
          dead.filter((item) => item.id !== id),
        );
        moved = true;
      });
      emit(OUTBOX_CHANGED);
      if (moved) emit(OUTBOX_RETRY, { entry_id: id });
      return moved;
    },

    /** Explicit, user-confirmed discard of a dead letter. */
    async dismissDead(id: string): Promise<void> {
      await locked(async () => {
        const dead = await readDeadIndex();
        await store.set(
          DEAD_INDEX_KEY,
          dead.filter((item) => item.id !== id),
        );
        await store.del(deadEntryKey(id));
        if (!id.startsWith('outbox:')) {
          await store.del(`outbox:dead:${id}`);
        }
        await store.del(deadPhotoKey(id));
      });
      emit(OUTBOX_CHANGED);
    },
  };
}

export const outbox = createOutbox();

/** Client-side uuid; crypto.randomUUID is available in every target browser. */
export function newEventId(): string {
  return crypto.randomUUID();
}
