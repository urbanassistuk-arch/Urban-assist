import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendOfferReply } from './offer-respond';

const jsonRes = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

afterEach(() => vi.unstubAllGlobals());

describe('sendOfferReply', () => {
  it('retries a lost response and reports the accept that landed', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch')) // response lost
      .mockResolvedValueOnce(jsonRes(200, { result: 'accepted', bookingId: 'b1', duplicate: true }));
    vi.stubGlobal('fetch', fetchMock);
    const reply = await sendOfferReply('o1', true);
    expect(reply).toEqual({ kind: 'accepted', bookingId: 'b1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries offer_locked (503) instead of showing an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonRes(503, { error: 'offer_locked' }, { 'retry-after': '0' }))
        .mockResolvedValueOnce(jsonRes(200, { result: 'accepted', bookingId: 'b1' })),
    );
    expect(await sendOfferReply('o1', true)).toMatchObject({ kind: 'accepted' });
  });

  it('maps outcomes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(200, { result: 'expired' })));
    expect(await sendOfferReply('o1', true)).toEqual({ kind: 'taken' });

    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(409, { error: 'provider_schedule_conflict' })));
    expect(await sendOfferReply('o1', true)).toEqual({ kind: 'conflict' });

    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(400, { error: 'offer_no_longer_pending' })));
    expect(await sendOfferReply('o1', true)).toEqual({ kind: 'taken' });

    vi.stubGlobal('fetch', vi.fn(async () => jsonRes(200, { result: 'declined' })));
    expect(await sendOfferReply('o1', false)).toEqual({ kind: 'declined' });
  });
});
