import { describe, it, expect, vi } from 'vitest';
import {
  submitProviderDocumentsForReview,
  dbsValidUntil,
  REQUIRED_DOC_TYPES,
  PROVIDER_DOC_TYPES,
} from './kyc-service';

const PROVIDER = 'provider-1';

function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

interface Doc {
  doc_type: string;
  expires_at?: string | null;
  issued_on?: string | null;
  purged_at?: string | null;
  storage_path?: string | null;
}

/** A row as the DB returns it: every selected column present. */
function row(doc: Doc) {
  return {
    doc_type: doc.doc_type,
    expires_at: doc.expires_at ?? null,
    issued_on: doc.issued_on ?? null,
    purged_at: doc.purged_at ?? null,
    storage_path: doc.storage_path === undefined ? `${doc.doc_type}.jpg` : doc.storage_path,
  };
}

function clients(docs: Doc[], updateErr: unknown = null) {
  const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: updateErr }) });
  const db = {
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ data: docs.map(row), error: null }),
      }),
    }),
  };
  const admin = { from: vi.fn().mockReturnValue({ update }) };
  return { db: db as never, admin: admin as never, update };
}

/** Every required type, current, unless overridden. */
function completeSet(overrides: Doc[] = []): Doc[] {
  const base: Doc[] = [
    { doc_type: 'id' },
    { doc_type: 'selfie' },
    { doc_type: 'dbs', issued_on: isoDaysFromNow(-30) },
  ];
  return base.map((d) => overrides.find((o) => o.doc_type === d.doc_type) ?? d);
}

describe('REQUIRED_DOC_TYPES', () => {
  it('requires a DBS certificate alongside identity documents', () => {
    expect([...REQUIRED_DOC_TYPES]).toEqual(['id', 'selfie', 'dbs']);
  });

  it('is a distinct list from the known types, so widening one does not gate the other', () => {
    // Identical today. The point is that they are separate literals: adding
    // 'insurance' to PROVIDER_DOC_TYPES must not make it mandatory for everyone.
    expect(PROVIDER_DOC_TYPES).not.toBe(REQUIRED_DOC_TYPES);
  });
});

describe('dbsValidUntil', () => {
  it('adds twelve months to the issue date', () => {
    expect(dbsValidUntil('2026-03-15')).toBe('2027-03-15');
  });

  it('rolls the year without drifting the day', () => {
    expect(dbsValidUntil('2026-01-31')).toBe('2027-01-31');
  });

  it('tolerates a full timestamp', () => {
    expect(dbsValidUntil('2026-03-15T09:30:00.000Z')).toBe('2027-03-15');
  });
});

describe('submitProviderDocumentsForReview', () => {
  it('is complete when id, selfie and a current DBS are on file', async () => {
    const { db, admin } = clients(completeSet());
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result).toEqual({ complete: true, status: 'pending', missing: [] });
  });

  it('reports dbs as missing when only identity documents are uploaded', async () => {
    const { db, admin } = clients([{ doc_type: 'id' }, { doc_type: 'selfie' }]);
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.complete).toBe(false);
    expect(result.missing).toEqual(['dbs']);
  });

  it('treats a DBS issued over twelve months ago as missing', async () => {
    const { db, admin } = clients(
      completeSet([{ doc_type: 'dbs', issued_on: isoDaysFromNow(-400) }]),
    );
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.missing).toEqual(['dbs']);
  });

  it('accepts a DBS issued just inside the window', async () => {
    const { db, admin } = clients(
      completeSet([{ doc_type: 'dbs', issued_on: isoDaysFromNow(-360) }]),
    );
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.complete).toBe(true);
  });

  it('rejects a DBS row with no issue date', async () => {
    const { db, admin } = clients(completeSet([{ doc_type: 'dbs', issued_on: null }]));
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.missing).toEqual(['dbs']);
  });

  it('rejects a DBS row whose scan was purged', async () => {
    const { db, admin } = clients(
      completeSet([
        {
          doc_type: 'dbs',
          issued_on: isoDaysFromNow(-30),
          purged_at: new Date().toISOString(),
          storage_path: null,
        },
      ]),
    );
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.missing).toEqual(['dbs']);
  });

  it('counts a document expiring today as still valid', async () => {
    // The old comparison parsed a `date` to midnight UTC and compared it against a
    // wall-clock instant, so anything expiring today read as already expired.
    const { db, admin } = clients(
      completeSet([{ doc_type: 'id', expires_at: isoDaysFromNow(0) }]),
    );
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.complete).toBe(true);
  });

  it('counts a document that expired yesterday as missing', async () => {
    const { db, admin } = clients(
      completeSet([{ doc_type: 'id', expires_at: isoDaysFromNow(-1) }]),
    );
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(result.missing).toEqual(['id']);
  });

  it('always writes pending, never approved, even on a complete submission', async () => {
    const { db, admin, update } = clients(completeSet());
    const result = await submitProviderDocumentsForReview(db, admin, PROVIDER);
    expect(update).toHaveBeenCalledWith({ kyc_status: 'pending' });
    expect(result.status).toBe('pending');
  });

  it('throws when the profile update fails rather than reporting success', async () => {
    const { db, admin } = clients(completeSet(), new Error('rls'));
    await expect(submitProviderDocumentsForReview(db, admin, PROVIDER)).rejects.toThrow('rls');
  });
});
