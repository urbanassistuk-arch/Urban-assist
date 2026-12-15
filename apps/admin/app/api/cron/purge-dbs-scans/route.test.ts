import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const remove = vi.fn();
const update = vi.fn();
const selectChain = vi.fn();
const pruneFirestoreRealtime = vi.fn();

vi.mock('@urban-assist/integrations/firebase/prune-admin', () => ({ pruneFirestoreRealtime }));
const expireUnpaidCardBookings = vi.fn(async () => ({ expired: 0, errors: 0 }));
vi.mock('@urban-assist/domain/bookings', () => ({ expireUnpaidCardBookings }));

function serviceRole() {
  return {
    from: vi.fn((table: string) => {
      if (table !== 'provider_documents') throw new Error(`unexpected table ${table}`);
      return {
        select: selectChain,
        update,
      };
    }),
    storage: { from: vi.fn(() => ({ remove })) },
  };
}

vi.mock('@urban-assist/db/server', () => ({
  createServiceRole: vi.fn(() => serviceRole()),
}));

const { GET, POST } = await import('./route');

function req(headers: Record<string, string>) {
  return new Request('http://local/api/cron/purge-dbs-scans', { headers }) as any;
}

/** The route chains filters then awaits; every link returns the same thenable. */
function dueRows(rows: Array<{ id: string; storage_path: string }>) {
  const chain: any = {
    eq: () => chain,
    is: () => chain,
    not: () => chain,
    lt: () => chain,
    limit: () => Promise.resolve({ data: rows, error: null }),
  };
  return chain;
}

describe('/api/cron/purge-dbs-scans', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('CRON_SECRET', 's3cret');
    remove.mockResolvedValue({ error: null });
    update.mockReturnValue({ in: vi.fn().mockResolvedValue({ error: null }) });
    selectChain.mockReturnValue(dueRows([{ id: 'doc-1', storage_path: 'p/dbs-1.pdf' }]));
    pruneFirestoreRealtime.mockResolvedValue({ statusEvents: 3, chatMessages: 2 });
  });

  it('never prunes Firestore for an unauthorised caller', async () => {
    await GET(req({ authorization: 'Bearer nope' }));
    expect(pruneFirestoreRealtime).not.toHaveBeenCalled();
  });

  it('a failed Firestore prune does not block the DBS purge', async () => {
    pruneFirestoreRealtime.mockRejectedValue(new Error('FAILED_PRECONDITION: index'));

    const res = await GET(req({ authorization: 'Bearer s3cret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ ok: true, purged: 1, firestore: { error: 'firestore_prune_failed' }, unpaidCard: { expired: 0, errors: 0 } });
    expect(remove).toHaveBeenCalledWith(['p/dbs-1.pdf']);
    expect(pruneFirestoreRealtime).toHaveBeenCalledWith(30);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails closed with 503 when no CRON_SECRET is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');

    const res = await GET(req({}));

    expect(res.status).toBe(503);
    expect(remove).not.toHaveBeenCalled();
  });

  it('rejects a wrong bearer with 401 and deletes nothing', async () => {
    const res = await POST(req({ authorization: 'Bearer wrong-but-same-len' }));

    expect(res.status).toBe(401);
    expect(remove).not.toHaveBeenCalled();
  });

  it('rejects a missing authorization header', async () => {
    const res = await GET(req({}));

    expect(res.status).toBe(401);
    expect(remove).not.toHaveBeenCalled();
  });

  it('deletes the stored file and marks the row purged', async () => {
    const res = await GET(req({ authorization: 'Bearer s3cret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ ok: true, purged: 1, firestore: { statusEvents: 3, chatMessages: 2 }, unpaidCard: { expired: 0, errors: 0 } });
    expect(remove).toHaveBeenCalledWith(['p/dbs-1.pdf']);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ storage_path: null, purged_at: expect.any(String) }),
    );
  });

  it('leaves rows unflagged when the storage delete fails', async () => {
    // Otherwise a failed remove loses track of files that are still in the bucket.
    remove.mockResolvedValue({ error: new Error('storage down') });

    const res = await GET(req({ authorization: 'Bearer s3cret' }));

    expect(res.status).toBe(500);
    expect(update).not.toHaveBeenCalled();
  });

  it('does nothing when no certificate is due', async () => {
    selectChain.mockReturnValue(dueRows([]));

    const res = await GET(req({ authorization: 'Bearer s3cret' }));
    const body = await res.json();

    expect(body).toEqual({ ok: true, purged: 0, firestore: { statusEvents: 3, chatMessages: 2 }, unpaidCard: { expired: 0, errors: 0 } });
    expect(remove).not.toHaveBeenCalled();
  });
});
