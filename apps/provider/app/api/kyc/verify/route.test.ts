import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const submitForReview = vi.fn();
let userRole: string | null = 'provider';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: userRole ? { role: userRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  })),
  createServiceRole: vi.fn(() => ({
    from: () => ({
      update: vi.fn(() => ({
        eq: () => Promise.resolve({ error: null }),
      })),
    }),
  })),
}));
vi.mock('@urban-assist/domain/providers', () => ({
  submitProviderDocumentsForReview: submitForReview,
}));

const { POST } = await import('./route');

function post(body: unknown) {
  return POST(
    new Request('http://local/api/kyc/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

describe('POST /api/provider kyc/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userRole = 'provider';
    getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
    submitForReview.mockResolvedValue({ status: 'pending' });
  });

  it('returns 403 for a customer session and never submits documents', async () => {
    userRole = 'customer';

    const res = await post({ bg_consent: true });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'forbidden' });
    expect(submitForReview).not.toHaveBeenCalled();
  });

  it('returns 401 without a session and never submits documents', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });

    const res = await post({ bg_consent: true });

    expect(res.status).toBe(401);
    expect(submitForReview).not.toHaveBeenCalled();
  });

  it('requires explicit background-check consent in the body', async () => {
    const res = await post({});

    expect(res.status).toBe(400);
    expect(submitForReview).not.toHaveBeenCalled();
  });

  it('flips the profile to pending and hands both clients to the document pipeline', async () => {
    const res = await post({ bg_consent: true });

    expect(res.status).toBe(200);
    expect(submitForReview).toHaveBeenCalledTimes(1);
    expect(submitForReview.mock.calls[0]?.[2]).toBe('provider-1');
  });

  it('surfaces pipeline failures as 400', async () => {
    submitForReview.mockRejectedValueOnce(new Error('no_documents'));

    const res = await post({ bg_consent: true });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'no_documents' });
  });

  it('returns the incomplete submission verbatim so the provider learns the DBS is missing', async () => {
    // A 200 here does not mean verified — it means recorded. The body is what the
    // client reads to tell the provider what is still outstanding.
    submitForReview.mockResolvedValueOnce({
      complete: false,
      status: 'pending',
      missing: ['dbs'],
    });

    const res = await post({ bg_consent: true });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      complete: false,
      status: 'pending',
      missing: ['dbs'],
    });
  });
});
