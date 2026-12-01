import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEmailConfigured, sendEmail } from './index';

const ORIGINAL = { key: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM };

afterEach(() => {
  process.env.RESEND_API_KEY = ORIGINAL.key;
  process.env.RESEND_FROM = ORIGINAL.from;
  vi.unstubAllGlobals();
});

function configure() {
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.RESEND_FROM = 'Urban Assist <hello@example.com>';
}

describe('sendEmail', () => {
  it('is a no-op when unconfigured, and never calls the API', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(isEmailConfigured()).toBe(false);
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', text: 'hi' })).resolves.toEqual({
      ok: true,
      id: null,
      skipped: 'not_configured',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts a normalised payload with the bearer key', async () => {
    configure();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 'msg_1' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', html: '<p>hi</p>' })).resolves.toEqual({
      ok: true,
      id: 'msg_1',
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      from: 'Urban Assist <hello@example.com>',
      to: ['a@example.com'],
      subject: 'hi',
      html: '<p>hi</p>',
    });
  });

  it('maps AbortError and TimeoutError to resend_timeout', async () => {
    configure();
    const timeoutErr = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(timeoutErr));
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', text: 'hi' })).resolves.toEqual({
      ok: false,
      error: 'resend_timeout',
    });

    const abortErr = Object.assign(new Error('aborted'), { name: 'AbortError' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abortErr));
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', text: 'hi' })).resolves.toEqual({
      ok: false,
      error: 'resend_timeout',
    });
  });

  it('surfaces API and network failures instead of throwing', async () => {
    configure();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({ message: 'domain not verified' }) }),
    );
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', text: 'hi' })).resolves.toEqual({
      ok: false,
      error: 'domain not verified',
    });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')));
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi', text: 'hi' })).resolves.toEqual({
      ok: false,
      error: 'ECONNRESET',
    });
  });

  it('rejects a body-less email before hitting the network', async () => {
    configure();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendEmail({ to: 'a@example.com', subject: 'hi' })).resolves.toEqual({
      ok: false,
      error: 'email_body_required',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
