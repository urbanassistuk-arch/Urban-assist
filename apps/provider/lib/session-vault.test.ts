import { describe, it, expect, beforeEach, vi } from 'vitest';

const mockPreferencesStore = new Map<string, string>();
let mockIsNative = true;

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      mockPreferencesStore.set(key, value);
    }),
    get: vi.fn(async ({ key }: { key: string }) => {
      return { value: mockPreferencesStore.get(key) ?? null };
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      mockPreferencesStore.delete(key);
    }),
    clear: vi.fn(async () => {
      mockPreferencesStore.clear();
    }),
  },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => mockIsNative),
  },
}));

import {
  SESSION_KEY,
  mirrorSessionToVault,
  rehydrateSessionFromVault,
  clearSessionVault,
  isNativePlatform,
  isSessionExpired,
  mirrorSessionToNative,
  rehydrateSessionFromNative,
  type ProviderSessionTokens,
} from './native/session-vault';

describe('Feature F07: Native Session Token Vault', () => {
  const validSession: ProviderSessionTokens = {
    access_token: 'valid-access-jwt-token-12345',
    refresh_token: 'valid-refresh-jwt-token-67890',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user_id: 'user-provider-uuid-001',
  };

  beforeEach(async () => {
    mockPreferencesStore.clear();
    mockIsNative = true;
    await clearSessionVault();
  });

  it('detects native platform state accurately', () => {
    expect(isNativePlatform()).toBe(true);
    mockIsNative = false;
    expect(isNativePlatform()).toBe(false);
  });

  it('mirrors session to native preferences with required fields', async () => {
    await mirrorSessionToVault(validSession);

    const stored = mockPreferencesStore.get(SESSION_KEY);
    expect(stored).toBeDefined();

    const parsed = JSON.parse(stored!);
    expect(parsed.access_token).toBe(validSession.access_token);
    expect(parsed.refresh_token).toBe(validSession.refresh_token);
    expect(parsed.expires_at).toBe(validSession.expires_at);
    expect(parsed.user_id).toBe(validSession.user_id);
  });

  it('mirrors session from Supabase Session object structure', async () => {
    const supabaseSession = {
      access_token: 'sb-access-token',
      refresh_token: 'sb-refresh-token',
      expires_at: 1899999999,
      user: {
        id: 'sb-user-id',
        email: 'pro@urbanassist.co.uk',
      },
    } as any;

    await mirrorSessionToNative(supabaseSession);
    const restored = await rehydrateSessionFromNative();
    expect(restored).not.toBeNull();
    expect(restored?.access_token).toBe('sb-access-token');
    expect(restored?.user_id).toBe('sb-user-id');
  });

  it('clears vault when null or incomplete session is mirrored', async () => {
    await mirrorSessionToVault(validSession);
    expect(mockPreferencesStore.get(SESSION_KEY)).toBeDefined();

    await mirrorSessionToVault(null);
    expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();

    // Partial session without refresh_token clears vault
    await mirrorSessionToVault({ access_token: 'only-access', refresh_token: '' } as any);
    expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();
  });

  it('rehydrates valid session from vault', async () => {
    await mirrorSessionToVault(validSession);

    const rehydrated = await rehydrateSessionFromVault();
    expect(rehydrated).toEqual(validSession);
  });

  it('gracefully handles malformed JSON without throwing', async () => {
    mockPreferencesStore.set(SESSION_KEY, 'INVALID{{{JSON-CORRUPTED');

    const result = await rehydrateSessionFromVault();
    expect(result).toBeNull();
  });

  it('rejects stored tokens missing access_token or refresh_token', async () => {
    mockPreferencesStore.set(SESSION_KEY, JSON.stringify({ access_token: 'test' }));
    expect(await rehydrateSessionFromVault()).toBeNull();

    mockPreferencesStore.set(SESSION_KEY, JSON.stringify({ refresh_token: 'test' }));
    expect(await rehydrateSessionFromVault()).toBeNull();
  });

  it('detects expired sessions and purges vault when validateExpiry is enabled', async () => {
    const expiredSession: ProviderSessionTokens = {
      access_token: 'expired-access',
      refresh_token: 'expired-refresh',
      expires_at: Math.floor(Date.now() / 1000) - 600, // 10 minutes ago
    };

    expect(isSessionExpired(expiredSession)).toBe(true);

    await mirrorSessionToVault(expiredSession);
    const result = await rehydrateSessionFromVault({ validateExpiry: true });
    expect(result).toBeNull();
    // Vault purged
    expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();
  });

  it('falls back to in-memory store in web environment when native platform is false', async () => {
    mockIsNative = false;

    await mirrorSessionToVault(validSession);
    // Preferences was NOT written
    expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();

    // But rehydrate still succeeds via fallback
    const rehydrated = await rehydrateSessionFromVault();
    expect(rehydrated?.access_token).toBe(validSession.access_token);

    await clearSessionVault();
    expect(await rehydrateSessionFromVault()).toBeNull();
  });
});
