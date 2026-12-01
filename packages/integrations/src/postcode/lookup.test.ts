import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_KEY = process.env.POSTCODE_LOOKUP_API_KEY;

vi.mock('@urban-assist/integrations/redis', () => ({
  getCached: vi.fn(async () => null),
  setCached: vi.fn(async () => {}),
  postcodeCacheKey: (pc: string) => `postcode:${pc}`,
  TTL: { POSTCODE_CACHE: 3600 },
}));

import { lookupPostcode } from './lookup';

describe('lookupPostcode', () => {
  beforeEach(() => {
    delete process.env.POSTCODE_LOOKUP_API_KEY;
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (ORIGINAL_KEY === undefined) delete process.env.POSTCODE_LOOKUP_API_KEY;
    else process.env.POSTCODE_LOOKUP_API_KEY = ORIGINAL_KEY;
    vi.unstubAllGlobals();
  });

  it('passes AbortSignal timeouts to postcodes.io and getAddress.io', async () => {
    process.env.POSTCODE_LOOKUP_API_KEY = 'ga_test';
    const seen: Array<{ url: string; signal: unknown }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        seen.push({ url, signal: init?.signal });
        if (url.includes('postcodes.io')) {
          return {
            ok: true,
            json: async () => ({
              result: {
                postcode: 'SW1A 1AA',
                latitude: 51.501,
                longitude: -0.141,
                admin_ward: 'St James',
                admin_district: 'Westminster',
                region: 'London',
              },
            }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({
            addresses: [{ line_1: '10 Downing St', town_or_city: 'London' }],
          }),
        } as Response;
      }),
    );

    const result = await lookupPostcode('sw1a 1aa');
    expect(result?.postcode).toBe('SW1A 1AA');
    expect(result?.addresses).toHaveLength(1);
    expect(seen).toHaveLength(2);
    expect(seen[0].url).toContain('api.postcodes.io');
    expect(seen[0].signal).toBeInstanceOf(AbortSignal);
    expect(seen[1].url).toContain('api.getAddress.io');
    expect(seen[1].signal).toBeInstanceOf(AbortSignal);
  });

  it('returns null instead of throwing when postcodes.io times out', async () => {
    const err = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(err));

    await expect(lookupPostcode('SW1A 1AA')).resolves.toBeNull();
  });

  it('keeps base result when optional getAddress.io fetch times out', async () => {
    process.env.POSTCODE_LOOKUP_API_KEY = 'ga_test';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('postcodes.io')) {
          return {
            ok: true,
            json: async () => ({
              result: {
                postcode: 'SW1A 1AA',
                latitude: 51.501,
                longitude: -0.141,
                admin_ward: null,
                admin_district: 'Westminster',
                region: 'London',
              },
            }),
          } as Response;
        }
        throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
      }),
    );

    const result = await lookupPostcode('SW1A 1AA');
    expect(result).toEqual({
      postcode: 'SW1A 1AA',
      lat: 51.501,
      lng: -0.141,
      admin_ward: null,
      admin_district: 'Westminster',
      region: 'London',
    });
  });
});
