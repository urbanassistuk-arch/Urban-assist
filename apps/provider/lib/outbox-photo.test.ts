import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOutboxEntry } from '../components/outbox-replayer';
import { createOutbox, memoryStore, type PhotoEntry, type OutboxEntry } from './outbox';
import { compressFieldPhoto } from './compress-image';

const jsonRes = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const T = '2026-11-02T10:00:00.000Z';
const photo: PhotoEntry = {
  id: '7a2d3e4f-0000-4000-8000-000000000009',
  kind: 'photo',
  booking_id: 'b1',
  photo: new Blob(['jpeg'], { type: 'image/jpeg' }),
  photo_name: 'job.jpg',
  occurred_at: T,
  created_at: T,
};

afterEach(() => vi.unstubAllGlobals());

describe('decoupled completion photo', () => {
  it('posts to /photo with the event id', async () => {
    const fetchMock = vi.fn(async () => jsonRes(200, { ok: true, duplicate: false }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendOutboxEntry(photo)).toBe('applied');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/jobs/b1/photo');
    expect((init.body as FormData).get('client_event_id')).toBe(photo.id);
  });

  it('never treats "booking already completed" as the photo having landed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(400, { error: 'invalid_status_transition' })));
    expect(await sendOutboxEntry(photo)).toEqual({ kind: 'needs_attention', error: 'invalid_status_transition' });
    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(502, { error: 'photo_upload_failed' })));
    expect(await sendOutboxEntry(photo)).toMatchObject({ kind: 'retry' });
  });

  it('round-trips the blob through storage under its own key', async () => {
    const box = createOutbox(memoryStore());
    await box.enqueue(photo);
    const loaded = await box.get(photo.id);
    expect(loaded?.kind).toBe('photo');
    expect((loaded as PhotoEntry).photo).toBe(photo.photo);
  });

  it('a stuck photo does not block a later cash confirmation for the same booking', async () => {
    const box = createOutbox(memoryStore());
    await box.enqueue({ id: 'c1', kind: 'complete', booking_id: 'b1', notes: 'done', occurred_at: T, created_at: T });
    await box.enqueue(photo);
    await box.enqueue({ id: 'cash1', kind: 'cash', booking_id: 'b1', occurred_at: T, created_at: T });

    const sent: string[] = [];
    await box.replay(async (entry: OutboxEntry) => {
      sent.push(entry.kind);
      return entry.kind === 'photo' ? { kind: 'retry', error: 'network' } : 'applied';
    });
    expect(sent).toEqual(['complete', 'photo', 'cash']);
    expect((await box.list()).map((m) => m.kind)).toEqual(['photo']); // photo kept for later

    // A photo that needs attention does not block the chain either.
    await box.enqueue({ id: 'cash2', kind: 'cash', booking_id: 'b1', occurred_at: T, created_at: T });
    const second: string[] = [];
    await box.replay(
      async (entry: OutboxEntry) => {
        second.push(entry.kind);
        return entry.kind === 'photo' ? { kind: 'needs_attention', error: 'invalid_completion_photo' } : 'applied';
      },
      { now: Date.now() + 10 * 60_000 },
    );
    expect(second).toEqual(['photo', 'cash']);
    expect((await box.listDead('b1')).map((m) => m.kind)).toEqual(['photo']);
  });
});

describe('compressFieldPhoto', () => {
  it('never returns a larger file than it was given', async () => {
    // jsdom has no createImageBitmap, so compressImage falls back to the input.
    const tiny = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    expect(await compressFieldPhoto(tiny, false)).toBe(tiny);
  });
});
