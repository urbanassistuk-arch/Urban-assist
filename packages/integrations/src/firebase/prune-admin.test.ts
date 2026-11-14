import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake Firestore: each query hands out docs from a shared pool, `limit` at a time.
let pools: Record<string, number>;
const commits: number[] = [];

function makeQuery(name: string) {
  const q = {
    where: () => q,
    limit: (n: number) => ({
      get: async () => {
        const take = Math.min(n, pools[name]);
        pools[name] -= take;
        const docs = Array.from({ length: take }, () => ({ ref: { firestore: { batch } } }));
        return { empty: take === 0, size: take, docs };
      },
    }),
  };
  return q;
}

function batch() {
  let n = 0;
  return { delete: () => void n++, commit: async () => void commits.push(n) };
}

vi.mock('firebase-admin/firestore', () => ({
  Timestamp: { fromDate: (d: Date) => d },
  getFirestore: () => ({
    collectionGroup: () => makeQuery('status'),
    collection: () => makeQuery('chat'),
  }),
}));
const getApp = vi.fn(() => ({}));
vi.mock('./status-admin', () => ({ getFirebaseAdminApp: () => getApp() }));

const { pruneFirestoreRealtime } = await import('./prune-admin');

describe('pruneFirestoreRealtime', () => {
  beforeEach(() => {
    commits.length = 0;
    getApp.mockReturnValue({});
  });

  it('deletes in batches of at most 400 and stops at the shared budget', async () => {
    pools = { status: 900, chat: 900 };
    const res = await pruneFirestoreRealtime(30, 1000);

    expect(res).toEqual({ statusEvents: 900, chatMessages: 100 });
    expect(Math.max(...commits)).toBeLessThanOrEqual(400);
    expect(pools.chat).toBe(800); // left for tomorrow's run
  });

  it('is a no-op without a Firebase service account', async () => {
    getApp.mockReturnValue(null as never);
    expect(await pruneFirestoreRealtime()).toBeNull();
  });
});
