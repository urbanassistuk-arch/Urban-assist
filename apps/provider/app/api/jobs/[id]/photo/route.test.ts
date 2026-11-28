import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const from = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
const update = vi.fn();
const limitPhoto = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({
    from,
    storage: { from: vi.fn(() => ({ upload, remove })) },
  })),
}));
vi.mock('@urban-assist/integrations/redis', () => ({
  photoUploadRateLimit: () => ({ limit: limitPhoto }),
  rateLimited: (res: { reset?: number } | undefined, error = 'too_many_requests', fallback = 60) => {
    const secs = res?.reset ? Math.max(1, Math.ceil((res.reset - Date.now()) / 1000)) : fallback;
    return Response.json({ error }, { status: 429, headers: { 'Retry-After': String(secs) } });
  },
}));

const { POST } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';
const EVENT_ID = '6f1a2b3c-0000-4000-8000-000000000001';
const PATH = `${JOB_ID}/${EVENT_ID}.jpg`;

let row: Record<string, unknown>;
let updateFilters: Record<string, unknown>;

function post(form: FormData) {
  return POST(new Request(`http://local/api/jobs/${JOB_ID}/photo`, { method: 'POST', body: form }), {
    params: Promise.resolve({ id: JOB_ID }),
  });
}

function formWith(photo: File | null = new File(['x'], 'job.jpg', { type: 'image/jpeg' })) {
  const form = new FormData();
  form.set('client_event_id', EVENT_ID);
  if (photo) form.set('photo', photo, photo.name);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  limitPhoto.mockResolvedValue({ success: true, reset: Date.now() + 3600_000 });
  row = {
    id: JOB_ID,
    provider_id: 'provider-1',
    status: 'completed',
    completion_report: JSON.stringify({ notes: 'done', storage_path: null }),
  };
  updateFilters = {};
  from.mockImplementation(() => {
    let patch: Record<string, unknown> | null = null;
    const builder: any = {
      select: () => builder,
      update: (p: Record<string, unknown>) => ((patch = p), update(p), builder),
      eq: (k: string, v: unknown) => {
        if (patch) updateFilters[k] = v;
        return builder;
      },
      maybeSingle: vi.fn(async () => ({ data: row, error: null })),
      then: (resolve: (v: unknown) => void) => resolve({ error: null }),
    };
    return builder;
  });
  upload.mockResolvedValue({ error: null });
  remove.mockResolvedValue({ error: null });
});

describe('POST /api/jobs/[id]/photo', () => {
  it('401 without a session', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post(formWith())).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('403 for another provider’s booking, nothing uploaded', async () => {
    row.provider_id = 'someone-else';
    expect((await post(formWith())).status).toBe(403);
    expect(upload).not.toHaveBeenCalled();
  });

  it('400 before the job is completed (the completion is sent first)', async () => {
    row.status = 'in_progress';
    const res = await post(formWith());
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: 'invalid_status_transition' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('requires a client_event_id and a supported image', async () => {
    const noId = new FormData();
    noId.set('photo', new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect((await post(noId)).status).toBe(400);
    expect((await post(formWith(new File(['x'], 'a.gif', { type: 'image/gif' })))).status).toBe(400);
  });

  it('uploads to a deterministic path and points the report at it, keeping the notes', async () => {
    const res = await post(formWith());
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, storage_path: PATH, duplicate: false });
    expect(upload).toHaveBeenCalledWith(PATH, expect.any(File), expect.objectContaining({ upsert: false }));
    expect(JSON.parse(update.mock.calls[0][0].completion_report)).toEqual({ notes: 'done', storage_path: PATH });
    expect(updateFilters).toMatchObject({ id: JOB_ID, provider_id: 'provider-1', status: 'completed' });
  });

  it('a replay whose object already exists (409) still attaches it and reports duplicate', async () => {
    upload.mockResolvedValueOnce({ error: { statusCode: '409', message: 'The resource already exists' } });
    const res = await post(formWith());
    await expect(res.json()).resolves.toEqual({ ok: true, storage_path: PATH, duplicate: true });
    expect(update).toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('a replay after the report already references it is a no-op duplicate', async () => {
    row.completion_report = JSON.stringify({ notes: 'done', storage_path: PATH });
    const res = await post(formWith());
    await expect(res.json()).resolves.toMatchObject({ duplicate: true });
    expect(upload).not.toHaveBeenCalled();
  });

  it('a storage failure is retryable (5xx), never a silent success', async () => {
    upload.mockResolvedValueOnce({ error: { statusCode: '500', message: 'boom' } });
    expect((await post(formWith())).status).toBe(502);
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 429 with Retry-After when photoUploadRateLimit triggers', async () => {
    limitPhoto.mockResolvedValueOnce({ success: false, reset: Date.now() + 600_000 });

    const res = await post(formWith());

    expect(res.status).toBe(429);
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(from).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });
});
