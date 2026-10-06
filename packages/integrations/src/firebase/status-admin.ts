import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { BookingStatusEventInput } from '@urban-assist/types';
import { createPrivateKey, createSign } from 'node:crypto';

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

function getServiceAccount(): FirebaseServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  let account: FirebaseServiceAccount;
  try {
    account = JSON.parse(raw) as FirebaseServiceAccount;
  } catch {
    throw new Error('firebase_service_account_json_invalid');
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error('firebase_service_account_invalid');
  }

  const privateKey = `${account.private_key
    .trim()
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\r\n?/g, '\n')}\n`;
  try {
    createPrivateKey(privateKey);
  } catch {
    throw new Error('firebase_private_key_invalid');
  }

  return { ...account, private_key: privateKey };
}

export function getFirebaseAdminApp(): App | null {
  const account = getServiceAccount();
  if (!account) return null;
  const appName = 'urban-assist-firestore';
  const existing = getApps().find((app) => app.name === appName);
  if (existing) return existing;
  try {
    return initializeApp(
      {
        credential: cert({
          projectId: account.project_id,
          clientEmail: account.client_email,
          privateKey: account.private_key,
        }),
        projectId: account.project_id,
      },
      appName,
    );
  } catch (error) {
    const concurrentlyInitialized = getApps().find((app) => app.name === appName);
    if (concurrentlyInitialized) return concurrentlyInitialized;
    throw error;
  }
}

let warnedMissingConfig = false;
let warnedInvalidConfig = false;

/**
 * Append one immutable event below bookings/{bookingId}/status_stream. The
 * Admin SDK bypasses client Firestore rules; browser clients remain read-only.
 */
export async function appendBookingStatus(
  input: BookingStatusEventInput,
  eventId?: string,
): Promise<string | null> {
  let app: App | null;
  try {
    app = getFirebaseAdminApp();
  } catch (error) {
    if (!warnedInvalidConfig) {
      warnedInvalidConfig = true;
      console.warn('[urban-assist] Firebase service account invalid — status sync disabled', error);
    }
    return null;
  }
  if (!app) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn('[urban-assist] Firebase service account missing — status sync disabled');
    }
    return null;
  }

  try {
    const collection = getFirestore(app)
      .collection('bookings')
      .doc(input.booking_id)
      .collection('status_stream');
    const ref = eventId ? collection.doc(eventId) : collection.doc();
    await ref.set({
      ...input,
      occurred_at: FieldValue.serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    console.warn('[urban-assist] Firestore status append failed', error);
    return null;
  }
}

const b64url = (input: string | Buffer): string =>
  Buffer.from(input).toString('base64url');

/**
 * Mint a Firebase custom token with node:crypto only. Mirrors firebase-admin's
 * createCustomToken claim-for-claim, but never loads firebase-admin/auth: that
 * entrypoint drags in jwks-rsa → jose (ESM-only), which crashes SSR with
 * ERR_REQUIRE_ESM when Turbopack externalises firebase-admin on Vercel.
 */
export async function createFirebaseCustomToken(uid: string): Promise<string> {
  const account = getServiceAccount();
  if (!account) throw new Error('firebase_not_configured');
  // Same bound firebase-admin enforces; Identity Toolkit rejects anything else.
  if (typeof uid !== 'string' || uid.length === 0 || uid.length > 128) {
    throw new Error('firebase_uid_invalid');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      iss: account.client_email,
      sub: account.client_email,
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      iat: now,
      exp: now + 3600,
      uid,
      claims: { urban_assist: true },
    }),
  );

  const sign = createSign('RSA-SHA256');
  sign.update(`${header}.${payload}`);
  const signature = sign.sign(account.private_key, 'base64url');

  return `${header}.${payload}.${signature}`;
}
