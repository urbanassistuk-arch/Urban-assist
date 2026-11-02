import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOutboxEntry } from '../components/outbox-replayer';
import { createOutbox, memoryStore, type CashEntry } from './outbox';

const jsonRes = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const cash: CashEntry = {
  id: '6f1c2f4e-2b7a-4c55-9a51-1d0a6b5c9e01',
  kind: 'cash',
  booking_id: 'b1',
  occurred_at: '2026-11-02T10:00:00.000Z',
  created_at: '2026-11-02T10:00:00.000Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('queued cash confirmation', () => {
  it('replays with the original tap time and event id', async () => {
    const fetchMock = vi.fn(async () => jsonRes(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendOutboxEntry(cash)).toBe('applied');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/cash-confirm');
    expect(JSON.parse(String(init.body))).toEqual({
      booking_id: 'b1',
      occurred_at: cash.occurred_at,
      client_event_id: cash.id,
    });
  });

  it('keeps the entry on a network failure or 5xx, dead-letters a definite 400', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await sendOutboxEntry(cash)).toMatchObject({ kind: 'retry' });

    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(503, { error: 'down' })));
    expect(await sendOutboxEntry(cash)).toMatchObject({ kind: 'retry' });

    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(400, { error: 'not_cash' })));
    expect(await sendOutboxEntry(cash)).toEqual({ kind: 'needs_attention', error: 'not_cash' });
  });

  it('queues behind a pending completion for the same booking (FIFO)', async () => {
    const box = createOutbox(memoryStore());
    await box.enqueue({
      id: 'c1', kind: 'complete', booking_id: 'b1', notes: 'done',
      occurred_at: cash.occurred_at, created_at: cash.created_at,
    });
    await box.enqueue(cash);
    const sent: string[] = [];
    await box.replay(async (entry) => {
      sent.push(entry.kind);
      return 'applied';
    });
    expect(sent).toEqual(['complete', 'cash']);
    expect(await box.list()).toEqual([]);
  });
});
