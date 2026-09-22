import { afterEach, describe, expect, it, vi } from 'vitest';
import { callSystemOne, isTypesafeConfigured } from './index';

const ORIGINAL = process.env.TYPESAFE_API_KEY;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.TYPESAFE_API_KEY;
  else process.env.TYPESAFE_API_KEY = ORIGINAL;
  vi.unstubAllGlobals();
});

const Q = {
  is_hot: { type: 'noul' as const, instructions: 'Is the drink hot?' },
};

describe('callSystemOne', () => {
  it('is a no-op without a key and never reaches the network', async () => {
    delete process.env.TYPESAFE_API_KEY;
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
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({}) }),
    );
    await expect(callSystemOne('x', Q)).resolves.toEqual({ ok: false, error: 'typesafe_http_429' });
  });

  it('returns ok:false on timeout without throwing', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    const err = new Error('aborted');
    err.name = 'TimeoutError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(err));
    await expect(callSystemOne('x', Q)).resolves.toEqual({ ok: false, error: 'typesafe_timeout' });
  });

  it('refuses an empty question set before hitting the network', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test_key';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(callSystemOne('x', {})).resolves.toEqual({ ok: false, error: 'no_questions' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
