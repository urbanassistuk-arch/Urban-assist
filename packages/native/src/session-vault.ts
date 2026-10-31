/**
 * packages/native/src/session-vault.ts (@urban-assist/native)
 *
 * Feature F07: Native Session Token Vault & Mirroring Engine
 *
 * Dual-layer token persistence:
 * 1. Native Platform (Capacitor Android): Serialized to Android SharedPreferences via @capacitor/preferences.
 * 2. Web / Browser / SSR Fallback: window.localStorage with in-memory Map fallback.
 */

import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import type { Session } from '@supabase/supabase-js';

export const SESSION_KEY = 'ua_pro_session_vault';

export interface ProviderSessionTokens {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user_id?: string;
}

// In-memory fallback store for SSR and environments where web storage is restricted
const inMemoryStore = new Map<string, string>();

/**
 * Returns true if running in a native Capacitor mobile container (Android/iOS).
 */
export function isNativePlatform(): boolean {
  try {
    return typeof Capacitor !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Safely retrieves window.localStorage, returning null in SSR or restricted sandbox environments.
 */
function getWebStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const testKey = '__ua_vault_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Validates whether a token payload is expired based on UNIX epoch seconds.
 */
export function isSessionExpired(session: { expires_at?: number } | null | undefined): boolean {
  if (!session || typeof session.expires_at !== 'number') {
    return false;
  }
  return session.expires_at < Math.floor(Date.now() / 1000);
}

/**
 * Parses and validates raw JSON payload from storage.
 * Gracefully returns null on malformed JSON or missing required tokens.
 */
function parseAndValidateTokens(raw: string): ProviderSessionTokens | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    if (
      typeof parsed.access_token !== 'string' ||
      !parsed.access_token.trim() ||
      typeof parsed.refresh_token !== 'string' ||
      !parsed.refresh_token.trim()
    ) {
      return null;
    }

    return {
      access_token: parsed.access_token,
      refresh_token: parsed.refresh_token,
      expires_at: typeof parsed.expires_at === 'number' ? parsed.expires_at : undefined,
      user_id: typeof parsed.user_id === 'string' ? parsed.user_id : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Mirrors the active Supabase session or tokens to the secure native vault.
 * If session is null or missing tokens, the vault is cleared.
 */
export async function mirrorSessionToVault(
  session: ProviderSessionTokens | Session | { access_token: string; refresh_token: string; [key: string]: any } | null
): Promise<void> {
  if (!session || !session.access_token || !session.refresh_token) {
    await clearSessionVault();
    return;
  }

  try {
    const userId = (session as any).user?.id ?? (session as any).user_id ?? undefined;
    const payload: ProviderSessionTokens = {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: typeof session.expires_at === 'number' ? session.expires_at : undefined,
      user_id: typeof userId === 'string' ? userId : undefined,
    };

    const serialized = JSON.stringify(payload);

    if (isNativePlatform()) {
      await Preferences.set({
        key: SESSION_KEY,
        value: serialized,
      });
    } else {
      const storage = getWebStorage();
      if (storage) {
        try {
          storage.setItem(SESSION_KEY, serialized);
        } catch {
          // Fall back to inMemoryStore below
        }
      }
      inMemoryStore.set(SESSION_KEY, serialized);
    }
  } catch (error) {
    console.warn('[SessionVault] Failed to mirror session to vault:', error);
  }
}

/**
 * Rehydrates session tokens from the native vault or web fallback.
 * Gracefully returns null if vault is empty, corrupt, or invalid.
 */
export async function rehydrateSessionFromVault(
  options?: { validateExpiry?: boolean }
): Promise<ProviderSessionTokens | null> {
  try {
    let rawValue: string | null = null;

    if (isNativePlatform()) {
      const { value } = await Preferences.get({ key: SESSION_KEY });
      rawValue = value;
    } else {
      const storage = getWebStorage();
      rawValue = storage ? storage.getItem(SESSION_KEY) : null;
      if (!rawValue) {
        rawValue = inMemoryStore.get(SESSION_KEY) ?? null;
      }
    }

    if (!rawValue) return null;

    const tokens = parseAndValidateTokens(rawValue);
    if (!tokens) return null;

    if (options?.validateExpiry && isSessionExpired(tokens)) {
      await clearSessionVault();
      return null;
    }

    return tokens;
  } catch (error) {
    console.warn('[SessionVault] Failed to rehydrate session from vault:', error);
    return null;
  }
}

/**
 * Completely clears session tokens from all persistence layers (Preferences, localStorage, memory).
 */
export async function clearSessionVault(): Promise<void> {
  try {
    if (isNativePlatform()) {
      await Preferences.remove({ key: SESSION_KEY });
    }
  } catch (error) {
    console.warn('[SessionVault] Failed to remove from native preferences:', error);
  }

  try {
    const storage = getWebStorage();
    if (storage) {
      storage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage deletion errors
  }

  inMemoryStore.delete(SESSION_KEY);
}

// Aliases for compatibility with PROJECT.md and E2E test contracts
export const mirrorSessionToNative = mirrorSessionToVault;
export const rehydrateSessionFromNative = rehydrateSessionFromVault;
export const purgeSessionVault = clearSessionVault;
