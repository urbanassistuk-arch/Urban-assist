import { afterEach, describe, expect, it, vi } from 'vitest';
import { callSystemOne, isTypesafeConfigured, isTypesafeDpaAcknowledged } from './index';

const ORIGINAL = process.env.TYPESAFE_API_KEY;
const ORIGINAL_DPA = process.env.TYPESAFE_DPA_ACKNOWLEDGED;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.TYPESAFE_API_KEY;
  else process.env.TYPESAFE_API_KEY = ORIGINAL;
  if (ORIGINAL_DPA === undefined) delete process.env.TYPESAFE_DPA_ACKNOWLEDGED;
  else process.env.TYPESAFE_DPA_ACKNOWLEDGED = ORIGINAL_DPA;
  vi.unstubAllGlobals();
});

const Q = {
  is_hot: { type: 'noul' as const, instructions: 'Is the drink hot?' },
};

// The Art. 9 gate. A key is NOT sufficient — it arrived by four different routes
// historically, including an agent harness injecting it into every dev shell.
describe('Art. 9 DPA gate', () => {
  it('refuses to call out when a key is present but the DPA is not acknowledged', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    delete process.env.TYPESAFE_DPA_ACKNOWLEDGED;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(isTypesafeConfigured()).toBe(false);
    await expect(callSystemOne({ x: 1 }, Q)).resolves.toEqual({
      ok: true,
      answers: null,
      model: null,
      skipped: 'dpa_not_acknowledged',
    });
    // The assertion that matters: no customer text left the process.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['1', 'yes', 'TRUE', 'True', '', ' true'])(
    'treats %p as NOT acknowledged — only the exact string "true" opens the gate',
    async (value) => {
      process.env.TYPESAFE_API_KEY = 'ts_test_key';
      process.env.TYPESAFE_DPA_ACKNOWLEDGED = value;
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      expect(isTypesafeDpaAcknowledged()).toBe(false);
      await expect(callSystemOne({ x: 1 }, Q)).resolves.toMatchObject({
        skipped: 'dpa_not_acknowledged',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe('callSystemOne', () => {
  it('is a no-op without a key and never reaches the network', async () => {
    delete process.env.TYPESAFE_API_KEY;
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(isTypesafeConfigured()).toBe(false);
    await expect(callSystemOne({ x: 1 }, Q)).resolves.toEqual({
      ok: true,
      answers: null,
      model: null,
      skipped: 'not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts state, model and questions with the bearer key', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        model: 'jev-1.13.0',
        answers: { is_hot: { type: 'noul', noul: 0.91 } },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(callSystemOne({ drink: 'tea' }, Q)).resolves.toEqual({
      ok: true,
      answers: { is_hot: { type: 'noul', noul: 0.91 } },
      model: 'jev-1.13.0',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.typesafe.ai/v1/systemone');
    expect(init.headers.Authorization).toBe('Bearer ts_test_key');
    expect(JSON.parse(init.body)).toEqual({
      state: { drink: 'tea' },
      model: 'jev-latest',
      questions: Q,
    });
  });

  it('returns ok:false on non-2xx without throwing', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({}) }),
    );
    await expect(callSystemOne('x', Q)).resolves.toEqual({ ok: false, error: 'typesafe_http_429' });
  });

  it('returns ok:false on timeout without throwing', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    const err = new Error('aborted');
    err.name = 'TimeoutError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(err));
    await expect(callSystemOne('x', Q)).resolves.toEqual({ ok: false, error: 'typesafe_timeout' });
  });

  it('refuses an empty question set before hitting the network', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(callSystemOne('x', {})).resolves.toEqual({ ok: false, error: 'no_questions' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
