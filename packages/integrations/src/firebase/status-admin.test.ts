import { createRequire } from 'node:module';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// createFirebaseCustomToken signs with node:crypto instead of firebase-admin/auth.
// Two things must stay true: the token is what Identity Toolkit expects (same
// claims firebase-admin's own createCustomToken emits, valid RS256 signature),
// and importing this module never pulls in jwks-rsa — that dependency is what
// crashed admin SSR on Vercel with ERR_REQUIRE_ESM (jose is ESM-only).

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;

const decode = (segment: string) =>
  JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as Record<string, unknown>;

describe('createFirebaseCustomToken', () => {
  const original = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  beforeEach(() => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      project_id: 'test-project',
      client_email: 'svc@test-project.iam.gserviceaccount.com',
      private_key: privatePem,
    });
  });

  afterEach(() => {
    if (original === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = original;
  });

  it('mints an RS256 JWT with the Firebase custom-token claims', async () => {
    const { createFirebaseCustomToken } = await import('./status-admin');
    const before = Math.floor(Date.now() / 1000);
    const token = await createFirebaseCustomToken('user-123');
    const [header, payload, signature] = token.split('.');

    expect(decode(header)).toEqual({ alg: 'RS256', typ: 'JWT' });

    const verify = createVerify('RSA-SHA256');
    verify.update(`${header}.${payload}`);
    expect(verify.verify(publicPem, signature, 'base64url')).toBe(true);

    const body = decode(payload);
    expect(body).toMatchObject({
      iss: 'svc@test-project.iam.gserviceaccount.com',
      sub: 'svc@test-project.iam.gserviceaccount.com',
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      uid: 'user-123',
      claims: { urban_assist: true },
    });
    expect(body.iat).toBeGreaterThanOrEqual(before);
    expect(body.exp).toBe((body.iat as number) + 3600);
  });

  it('rejects uids Identity Toolkit would reject', async () => {
    const { createFirebaseCustomToken } = await import('./status-admin');
    await expect(createFirebaseCustomToken('')).rejects.toThrow('firebase_uid_invalid');
    await expect(createFirebaseCustomToken('x'.repeat(129))).rejects.toThrow('firebase_uid_invalid');
  });

  it('fails closed without a service account', async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const { createFirebaseCustomToken } = await import('./status-admin');
    await expect(createFirebaseCustomToken('user-123')).rejects.toThrow('firebase_not_configured');
  });

  it('never loads firebase-admin/auth or jwks-rsa', async () => {
    await import('./status-admin');
    const loaded = Object.keys(createRequire(import.meta.url).cache).map((p) => p.replace(/\\/g, '/'));
    expect(loaded.filter((p) => /jwks-rsa|firebase-admin\/lib\/auth\//.test(p))).toEqual([]);
  });
});
