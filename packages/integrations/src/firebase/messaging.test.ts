import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_SA = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

function setServiceAccount() {
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: 'urban-assist-test',
    client_email: 'fcm@urban-assist-test.iam.gserviceaccount.com',
    private_key: privateKey,
  });
}

function mockDb(tokens: string[]) {
  const deleted: string[] = [];
  return {
    deleted,
    db: {
      from: () => ({
        select: () => ({
          eq: async () => ({ data: tokens.map((token) => ({ token })), error: null }),
        }),
        delete: () => ({
          eq: async (_col: string, tok: string) => {
            deleted.push(tok);
            return { error: null };
          },
        }),
      }),
    } as any,
  };
}

describe('sendPush', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    if (ORIGINAL_SA === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = ORIGINAL_SA;
    vi.unstubAllGlobals();
  });

  it('attaches AbortSignal timeouts to OAuth and FCM fetches and isolates per-token timeouts', async () => {
    setServiceAccount();
    const calls: Array<{ url: string; signal: unknown }> = [];
    const timeoutErr = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    let sendAttempt = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, signal: init?.signal });
      if (url.includes('oauth2.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'oauth-tok', expires_in: 3600 }),
        } as Response;
      }
      sendAttempt += 1;
      if (sendAttempt === 1) throw timeoutErr;
      return { ok: true, status: 200, json: async () => ({ name: 'msg-2' }) } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const { sendPush } = await import('./messaging');
    const { db } = mockDb(['tok-1', 'tok-2']);
    const delivered = await sendPush(db, 'profile-1', { title: 'Job update', body: 'Hello' });

    expect(delivered).toBe(1);
    expect(calls).toHaveLength(3);
    expect(calls[0].url).toContain('oauth2.googleapis.com/token');
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
    expect(calls[1].url).toContain('fcm.googleapis.com/v1/projects/urban-assist-test/messages:send');
    expect(calls[1].signal).toBeInstanceOf(AbortSignal);
    expect(calls[2].signal).toBeInstanceOf(AbortSignal);
  });

  it('prunes 404 tokens without dropping remaining healthy tokens', async () => {
    setServiceAccount();
    let sendAttempt = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'oauth-tok', expires_in: 3600 }),
        } as Response;
      }
      sendAttempt += 1;
      if (sendAttempt === 1) return { ok: false, status: 404 } as Response;
      return { ok: true, status: 200 } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const { sendPush } = await import('./messaging');
    const { db, deleted } = mockDb(['dead-tok', 'live-tok']);
    const delivered = await sendPush(db, 'profile-1', { title: 'Hi', body: 'There' });

    expect(delivered).toBe(1);
    expect(deleted).toEqual(['dead-tok']);
  });
});
