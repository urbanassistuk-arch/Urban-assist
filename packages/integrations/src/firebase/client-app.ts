'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInWithCustomToken } from 'firebase/auth';

let authentication: Promise<{ app: FirebaseApp; uid: string }> | null = null;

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
  if (auth.currentUser) return { app, uid: auth.currentUser.uid };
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
