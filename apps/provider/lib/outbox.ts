/**
 * Offline outbox for job events (PR6, docs/PLAN-provider-field-2026-09-07.md).
 *
 * When a status transition or a completion report fails on the network, the
 * job screen enqueues it here instead of dropping it. `OutboxReplayer` replays
 * the queue on mount, on `online`, and when the tab becomes visible.
 *
 * Storage is one IndexedDB key holding the whole array (idb-keyval): the queue
 * is a handful of entries per provider, and a single key keeps read-modify-write
 * trivial. Blobs (the compressed completion photo) survive in IndexedDB, which
 * localStorage could not do.
 *
 * Ordering is FIFO **per booking**. A rejected entry (the server said the
 * transition no longer applies) drops itself and every later entry for the same
 * booking — the later ones were chained on the state it failed to reach.
 * A network failure stops the whole replay and keeps everything.
 *
 * `store` is injectable so the replay logic is unit-tested without IndexedDB.
 */
import { get, set } from 'idb-keyval';

export type StatusEntry = {
  id: string; // = client_event_id sent to the server
  kind: 'status';
  booking_id: string;
  status: 'on_the_way' | 'arrived' | 'in_progress' | 'cancelled';
  start_code?: string;
  cancellation_reason?: string;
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

export type OutboxEntry = StatusEntry | CompleteEntry;

export type SendResult =
  | 'applied'
  | 'duplicate'
  | { kind: 'network' }
  | { kind: 'rejected'; error: string };

export type ReplayReport = {
  applied: string[]; // booking ids whose queue advanced
  rejected: { booking_id: string; error: string }[];
  halted: boolean; // a network failure stopped the replay; entries kept
};

export interface OutboxStore {
  read(): Promise<OutboxEntry[]>;
  write(entries: OutboxEntry[]): Promise<void>;
}

const KEY = 'job-outbox';
/** Fired on the window after every change so the banner can show a count. */
export const OUTBOX_CHANGED = 'outbox:changed';
/** Fired per booking whose queued events were applied by a replay. */
export const OUTBOX_APPLIED = 'outbox:applied';
/** Fired per booking whose queued event the server rejected. */
export const OUTBOX_REJECTED = 'outbox:rejected';

// No IndexedDB (jsdom, a locked-down browser profile): the outbox degrades to
// an empty, write-only queue instead of throwing out of every effect that
// touches it. The job screen then behaves exactly as PR5 shipped it.
const hasIndexedDB = () => typeof indexedDB !== 'undefined';

export const idbStore: OutboxStore = {
  async read() {
    if (!hasIndexedDB()) return [];
    try {
      return (await get<OutboxEntry[]>(KEY)) ?? [];
    } catch {
      return [];
    }
  },
  async write(entries) {
    if (!hasIndexedDB()) return;
    try {
      await set(KEY, entries);
    } catch {
      /* quota or private mode — the replay simply has nothing to send */
    }
  },
};

export function memoryStore(initial: OutboxEntry[] = []): OutboxStore {
  let entries = [...initial];
  return {
    async read() {
      return [...entries];
    },
    async write(next) {
      entries = [...next];
    },
  };
}

function emit(name: string, detail?: unknown) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function createOutbox(store: OutboxStore = idbStore) {
  // Replays and enqueues serialise through this promise so a replay cannot
  // read the array while an enqueue is writing it.
  let chain: Promise<unknown> = Promise.resolve();
  const locked = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };

  return {
    async enqueue(entry: OutboxEntry): Promise<void> {
      await locked(async () => {
        const entries = await store.read();
        entries.push(entry);
        await store.write(entries);
      });
      emit(OUTBOX_CHANGED);
    },

    async list(): Promise<OutboxEntry[]> {
      return store.read();
    },

    async remove(id: string): Promise<void> {
      await locked(async () => {
        const entries = await store.read();
        await store.write(entries.filter((e) => e.id !== id));
      });
      emit(OUTBOX_CHANGED);
    },

    /**
     * Send entries in order, one booking at a time. `send` is injected so the
     * queue never knows about fetch.
     */
    async replay(send: (entry: OutboxEntry) => Promise<SendResult>): Promise<ReplayReport> {
      const report: ReplayReport = { applied: [], rejected: [], halted: false };
      await locked(async () => {
        let entries = await store.read();
        if (entries.length === 0) return;

        // Bookings in first-seen order; within a booking, insertion order.
        const bookingIds = [...new Set(entries.map((e) => e.booking_id))];
        for (const bookingId of bookingIds) {
          if (report.halted) break;
          const own = entries.filter((e) => e.booking_id === bookingId);
          for (const entry of own) {
            const result = await send(entry);
            if (result === 'applied' || result === 'duplicate') {
              entries = entries.filter((e) => e.id !== entry.id);
              if (!report.applied.includes(bookingId)) report.applied.push(bookingId);
              continue;
            }
            if (result.kind === 'network') {
              report.halted = true;
              break;
            }
            // rejected: this entry and everything after it for this booking is moot.
            entries = entries.filter((e) => e.booking_id !== bookingId);
            report.rejected.push({ booking_id: bookingId, error: result.error });
            break;
          }
        }
        await store.write(entries);
      });
      emit(OUTBOX_CHANGED);
      for (const bookingId of report.applied) emit(OUTBOX_APPLIED, { booking_id: bookingId });
      for (const r of report.rejected) emit(OUTBOX_REJECTED, r);
      return report;
    },
  };
}

export const outbox = createOutbox();

/** Client-side uuid; crypto.randomUUID is available in every target browser. */
export function newEventId(): string {
  return crypto.randomUUID();
}
