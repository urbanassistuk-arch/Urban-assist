'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signOut } from 'firebase/auth';

let authentication: Promise<{ app: FirebaseApp; uid: string }> | null = null;
let authenticationUid: string | null = null;

/** The uid a Firebase custom token was minted for (JWT payload claim). */
function tokenUid(customToken: string): string | null {
  try {
    const part = customToken.split('.')[1] ?? '';
    const uid = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).uid;
    return typeof uid === 'string' ? uid : null;
  } catch {
    return null;
  }
}

/** Call on every app logout so the next account on this browser can't inherit the session. */
export async function signOutFirebase() {
  authentication = null;
  authenticationUid = null;
  if (!getApps().length) return;
  await signOut(getAuth(getApp())).catch(() => {});
}

// Auth sign-in failing with a configuration error (Firebase Auth not enabled
// for the project) is permanent for the session — without this flag every
// screen that mounts a realtime hook re-fetches a token and re-fails with a
// visible 400 in the console.
const DISABLED_KEY = 'ua_firebase_auth_disabled';
let disabledThisSession = false;

function isDisabled(): boolean {
  if (disabledThisSession) return true;
  try {
    return sessionStorage.getItem(DISABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function markDisabled() {
  disabledThisSession = true;
  try {
    sessionStorage.setItem(DISABLED_KEY, '1');
  } catch {
    /* module flag still covers this tab's SPA lifetime */
  }
}

function isConfigurationError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const message = (error as { message?: string })?.message ?? '';
  return (
    code === 'auth/configuration-not-found' ||
    code === 'auth/operation-not-allowed' ||
    message.includes('CONFIGURATION_NOT_FOUND')
  );
}

function getFirebaseClientApp(): FirebaseApp {
  if (getApps().length) return getApp();
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (!config.apiKey || !config.projectId || !config.appId) {
    throw new Error('firebase_client_not_configured');
  }
  return initializeApp(config);
}

export async function authenticateFirebase(customToken: string) {
  if (isDisabled()) throw new Error('firebase_auth_disabled_for_session');
  const app = getFirebaseClientApp();
  const auth = getAuth(app);
  // Aikido 13: Firebase persists its user in IndexedDB across app logouts. Only reuse it
  // when it is the account this token was minted for; otherwise sign it out first.
  const expected = tokenUid(customToken);
  if (auth.currentUser && expected && auth.currentUser.uid === expected) {
    return { app, uid: auth.currentUser.uid };
  }
  if (auth.currentUser) await signOut(auth);
  if (authenticationUid !== expected) authentication = null;
  authenticationUid = expected;
  authentication ??= signInWithCustomToken(auth, customToken)
    .then((credential) => ({ app, uid: credential.user.uid }))
    .catch((error) => {
      authentication = null;
      if (isConfigurationError(error)) {
        markDisabled();
        console.warn(
          '[urban-assist] Firebase Auth is not enabled for this project — realtime enhancements disabled for this session. Enable it in Firebase console → Authentication → Get started.',
        );
      }
      throw error;
    });
  return authentication;
}
