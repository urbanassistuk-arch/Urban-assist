import { describe, expect, it, vi } from 'vitest';
import { ensureCoords } from './ensure-coords';

const ok = (body: unknown) =>
  ({ ok: true, json: async () => body }) as unknown as Response;
const notFound = () => ({ ok: false, json: async () => ({}) }) as unknown as Response;

describe('ensureCoords', () => {
  it('geocodes when the customer typed the address manually', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ lat: 51.52, lng: -0.1 }));

    await expect(ensureCoords('EC1A 1BB', null, null, fetchFn)).resolves.toEqual({
      lat: 51.52,
      lng: -0.1,
    });
    expect(fetchFn).toHaveBeenCalledWith('/api/postcode/EC1A%201BB');
  });

  it('does not refetch when Find already returned coordinates', async () => {
    const fetchFn = vi.fn();

    await expect(ensureCoords('EC1A 1BB', 51.5, -0.12, fetchFn)).resolves.toEqual({
      lat: 51.5,
      lng: -0.12,
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  // The whole point: the caller must not reach its insert.
  it('throws when the postcode does not resolve', async () => {
    await expect(ensureCoords('EC1A 1BB', null, null, vi.fn().mockResolvedValue(notFound())))
      .rejects.toThrow(/could not find that postcode/i);
  });

  it('throws when the lookup returns a body without usable coordinates', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ lat: null, lng: null }));

    await expect(ensureCoords('EC1A 1BB', null, null, fetchFn)).rejects.toThrow(
      /could not find that postcode/i,
    );
  });

  it('geocodes when only one coordinate is present', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok({ lat: 51.52, lng: -0.1 }));

    await ensureCoords('EC1A 1BB', 51.5, null, fetchFn);
    expect(fetchFn).toHaveBeenCalled();
  });
});
