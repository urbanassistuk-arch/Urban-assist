import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Preferences mock backing store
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
  isSessionExpired,
  isNativePlatform,
  type ProviderSessionTokens,
} from './native/session-vault';

describe('Adversarial Challenge: Session Vault & Offline Fallback', () => {
  const validBaseSession: ProviderSessionTokens = {
    access_token: 'adv-valid-access-token-jwt',
    refresh_token: 'adv-valid-refresh-token-jwt',
    expires_at: Math.floor(Date.now() / 1000) + 7200,
    user_id: 'adv-user-id-001',
  };

  beforeEach(async () => {
    mockPreferencesStore.clear();
    mockIsNative = true;
    await clearSessionVault();
  });

  it('verifies mock isNativePlatform is active', () => {
    expect(isNativePlatform()).toBe(true);
  });

  // --------------------------------------------------------------------------
  // 1. Corrupted Preferences Values
  // --------------------------------------------------------------------------
  describe('1. Corrupted Preferences Values', () => {
    it('handles unicode gibberish, zalgo text, and unescaped characters without throwing', async () => {
      const corruptPayloads = [
        '\u0000\u0001\u0002\uFFFF\uD800\uDFFF',
        '﷽ 𒈙 𒐫 ﷽ 🔥 💀 🚀 ⚡',
        'T̴h̵e̴ ̶v̸a̵u̸l̶t̵ ̶c̷o̶r̶r̶u̵p̴t̴i̸o̵n̴',
        'null\x00undefined\x1b',
        '{"access_token": "\u0000\u001f\u007f", "refresh_token": "valid"}',
      ];

      for (const payload of corruptPayloads) {
        mockPreferencesStore.set(SESSION_KEY, payload);
        const result = await rehydrateSessionFromVault();
        if (result !== null) {
          expect(typeof result.access_token).toBe('string');
          expect(typeof result.refresh_token).toBe('string');
        }
      }
    });

    it('handles non-object JSON (primitives, arrays) gracefully returning null', async () => {
      const nonObjectJson = [
        JSON.stringify('just a string'),
        JSON.stringify(123456),
        JSON.stringify(true),
        JSON.stringify(false),
        JSON.stringify(null),
        JSON.stringify([1, 2, 3]),
        JSON.stringify(['access_token', 'refresh_token']),
        JSON.stringify([{ access_token: 'a', refresh_token: 'b' }]),
      ];

      for (const raw of nonObjectJson) {
        mockPreferencesStore.set(SESSION_KEY, raw);
        const result = await rehydrateSessionFromVault();
        expect(result).toBeNull();
      }
    });

    it('handles truncated JSON fragments gracefully returning null', async () => {
      const truncatedJson = [
        '{',
        '{"',
        '{"access_token":',
        '{"access_token": "valid"',
        '{"access_token": "valid", "refresh_token":',
        '{"access_token": "valid", "refresh_token": "valid"',
        '{"access_token": "valid", "refresh_token": "valid",',
        '{"access_token": "valid", "refresh_token": "valid", "expires_at": 17',
      ];

      for (const fragment of truncatedJson) {
        mockPreferencesStore.set(SESSION_KEY, fragment);
        const result = await rehydrateSessionFromVault();
        expect(result).toBeNull();
      }
    });

    it('handles empty and whitespace strings gracefully returning null', async () => {
      const emptyStrings = ['', ' ', '   ', '\t\n\r', '\n\n', '    \r\n'];

      for (const empty of emptyStrings) {
        mockPreferencesStore.set(SESSION_KEY, empty);
        const result = await rehydrateSessionFromVault();
        expect(result).toBeNull();
      }
    });

    it('handles large payload pressure (500KB) without buffer overflow', async () => {
      const giantString = 'A'.repeat(500 * 1024);
      mockPreferencesStore.set(SESSION_KEY, giantString);

      const result = await rehydrateSessionFromVault();
      expect(result).toBeNull();
    });
  });

  // --------------------------------------------------------------------------
  // 2. Boundary Condition Timestamps
  // --------------------------------------------------------------------------
  describe('2. Boundary Condition Timestamps', () => {
    it('evaluates session expired by exactly 1 second as expired', () => {
      const now = Math.floor(Date.now() / 1000);
      const expiredByOne = { expires_at: now - 1 };
      expect(isSessionExpired(expiredByOne)).toBe(true);
    });

    it('evaluates session valid for 1 second as NOT expired', () => {
      const now = Math.floor(Date.now() / 1000);
      const validForOne = { expires_at: now + 1 };
      expect(isSessionExpired(validForOne)).toBe(false);
    });

    it('evaluates session expiring at exact current second as NOT strictly expired', () => {
      const now = Math.floor(Date.now() / 1000);
      const exactNow = { expires_at: now };
      expect(isSessionExpired(exactNow)).toBe(false);
    });

    it('evaluates epoch 0 (1970-01-01) as expired', () => {
      expect(isSessionExpired({ expires_at: 0 })).toBe(true);
    });

    it('evaluates negative epoch (-86400) as expired', () => {
      expect(isSessionExpired({ expires_at: -86400 })).toBe(true);
    });

    it('evaluates year 2038 (2147483647) and far future as NOT expired', () => {
      expect(isSessionExpired({ expires_at: 2147483647 })).toBe(false);
      expect(isSessionExpired({ expires_at: Number.MAX_SAFE_INTEGER })).toBe(false);
    });

    it('handles missing or non-numeric expires_at as non-expiring/safe (returns false)', () => {
      expect(isSessionExpired(null)).toBe(false);
      expect(isSessionExpired(undefined)).toBe(false);
      expect(isSessionExpired({})).toBe(false);
      expect(isSessionExpired({ expires_at: undefined })).toBe(false);
      expect(isSessionExpired({ expires_at: '2026-10-31' as any })).toBe(false);
      expect(isSessionExpired({ expires_at: null as any })).toBe(false);
    });

    it('purges vault on rehydrate when validateExpiry is true for expired-by-1s token', async () => {
      const now = Math.floor(Date.now() / 1000);
      const sessionJustExpired: ProviderSessionTokens = {
        ...validBaseSession,
        expires_at: now - 1,
      };

      await mirrorSessionToVault(sessionJustExpired);
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeDefined();

      const restored = await rehydrateSessionFromVault({ validateExpiry: true });
      expect(restored).toBeNull();
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();
    });
  });

  // --------------------------------------------------------------------------
  // 3. Missing Fields in Session
  // --------------------------------------------------------------------------
  describe('3. Missing Fields in Session', () => {
    it('purges vault when mirrored session is missing refresh_token', async () => {
      await mirrorSessionToVault(validBaseSession);
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeDefined();

      // Mirror partial session missing refresh_token
      await mirrorSessionToVault({ access_token: 'some-token' } as any);
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();
      expect(await rehydrateSessionFromVault()).toBeNull();
    });

    it('purges vault when mirrored session is missing access_token', async () => {
      await mirrorSessionToVault(validBaseSession);
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeDefined();

      // Mirror partial session missing access_token
      await mirrorSessionToVault({ refresh_token: 'some-refresh' } as any);
      expect(mockPreferencesStore.get(SESSION_KEY)).toBeUndefined();
      expect(await rehydrateSessionFromVault()).toBeNull();
    });

    it('purges vault when tokens are whitespace-only strings', async () => {
      await mirrorSessionToVault({
        access_token: '   ',
        refresh_token: 'valid',
      } as any);
      const check1 = await rehydrateSessionFromVault();
      expect(check1).toBeNull();

      await mirrorSessionToVault({
        access_token: 'valid',
        refresh_token: '   \t\n',
      } as any);
      const check2 = await rehydrateSessionFromVault();
      expect(check2).toBeNull();
    });

    it('handles session with null or missing user object cleanly', async () => {
      const sessionWithNullUser = {
        access_token: 'valid-access',
        refresh_token: 'valid-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: null,
      } as any;

      await mirrorSessionToVault(sessionWithNullUser);
      const result = await rehydrateSessionFromVault();

      expect(result).not.toBeNull();
      expect(result?.access_token).toBe('valid-access');
      expect(result?.refresh_token).toBe('valid-refresh');
      expect(result?.user_id).toBeUndefined();
    });

    it('handles session with malformed user object (user as primitive number/string)', async () => {
      const sessionWithPrimitiveUser = {
        access_token: 'valid-access-2',
        refresh_token: 'valid-refresh-2',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: 12345,
      } as any;

      await mirrorSessionToVault(sessionWithPrimitiveUser);
      const result = await rehydrateSessionFromVault();

      expect(result).not.toBeNull();
      expect(result?.access_token).toBe('valid-access-2');
      expect(result?.user_id).toBeUndefined();
    });
  });

  // --------------------------------------------------------------------------
  // 4. Concurrency Stress Testing
  // --------------------------------------------------------------------------
  describe('4. Concurrency Stress Testing', () => {
    it('survives 100 rapid concurrent mirror calls without corruption or race crashes', async () => {
      const promises: Promise<void>[] = [];

      for (let i = 0; i < 100; i++) {
        promises.push(
          mirrorSessionToVault({
            access_token: `token-${i}`,
            refresh_token: `refresh-${i}`,
            expires_at: Math.floor(Date.now() / 1000) + 3600 + i,
            user_id: `user-${i}`,
          })
        );
      }

      await Promise.all(promises);

      const restored = await rehydrateSessionFromVault();
      expect(restored).not.toBeNull();
      expect(restored?.access_token).toMatch(/^token-\d+$/);
      expect(restored?.refresh_token).toMatch(/^refresh-\d+$/);
    });

    it('handles interleaved rapid mirror and clear calls safely', async () => {
      const operations: Promise<void>[] = [];

      for (let i = 0; i < 50; i++) {
        if (i % 2 === 0) {
          operations.push(
            mirrorSessionToVault({
              access_token: `interleaved-token-${i}`,
              refresh_token: `interleaved-refresh-${i}`,
            })
          );
        } else {
          operations.push(clearSessionVault());
        }
      }

      await Promise.all(operations);

      const finalResult = await rehydrateSessionFromVault();
      if (finalResult !== null) {
        expect(typeof finalResult.access_token).toBe('string');
        expect(typeof finalResult.refresh_token).toBe('string');
      } else {
        expect(finalResult).toBeNull();
      }
    });

    it('survives concurrent operations in Web/in-memory fallback mode (native = false)', async () => {
      mockIsNative = false;
      const promises: Promise<void>[] = [];

      for (let i = 0; i < 50; i++) {
        promises.push(
          mirrorSessionToVault({
            access_token: `web-token-${i}`,
            refresh_token: `web-refresh-${i}`,
          })
        );
      }

      await Promise.all(promises);
      const restored = await rehydrateSessionFromVault();
      expect(restored).not.toBeNull();
      expect(restored?.access_token).toMatch(/^web-token-\d+$/);

      await clearSessionVault();
      expect(await rehydrateSessionFromVault()).toBeNull();
    });
  });

  // --------------------------------------------------------------------------
  // 5. Offline Fallback (offline.html) Adversarial Security & DOM Audit
  // --------------------------------------------------------------------------
  describe('5. Offline Fallback (offline.html) Adversarial Security & DOM Audit', () => {
    const publicPath = path.resolve(__dirname, '../public/offline.html');
    const nativeAssetPath = path.resolve(
      __dirname,
      '../android/app/src/main/assets/public/offline.html'
    );

    it('verifies offline.html exists in both web public and Android native assets', () => {
      expect(fs.existsSync(publicPath)).toBe(true);
      expect(fs.existsSync(nativeAssetPath)).toBe(true);
    });

    it('verifies bit-for-bit identity between public and native assets', () => {
      const publicContent = fs.readFileSync(publicPath, 'utf8');
      const nativeContent = fs.readFileSync(nativeAssetPath, 'utf8');
      expect(publicContent).toBe(nativeContent);
    });

    it('verifies ZERO external network dependencies (no external scripts, styles, or fonts)', () => {
      const html = fs.readFileSync(publicPath, 'utf8');

      // Check external script tags
      const scriptSrcMatches = html.match(/<script[^>]+src=["']([^"']+)["']/gi);
      expect(scriptSrcMatches).toBeNull();

      // Check external stylesheet tags
      const linkRelMatches = html.match(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi);
      expect(linkRelMatches).toBeNull();

      // Check for CSS @import or url(...) pointing to http/https/cdn
      expect(html).not.toMatch(/@import\s+url\(/i);
      expect(html).not.toMatch(/url\(["']?https?:\/\//i);

      // Check for any remote font CDNs
      expect(html).not.toMatch(/fonts\.googleapis\.com/i);
      expect(html).not.toMatch(/fonts\.gstatic\.com/i);
      expect(html).not.toMatch(/cdnjs\.cloudflare\.com/i);
      expect(html).not.toMatch(/unpkg\.com/i);
      expect(html).not.toMatch(/cdn\.jsdelivr\.net/i);
    });

    it('verifies strict DOM contract elements and brand palette tokens', () => {
      const html = fs.readFileSync(publicPath, 'utf8');

      // Brand colors
      expect(html).toContain('--bg: #F9F9F9;');
      expect(html).toContain('--ink: #092634;');
      expect(html).toContain('--accent: #FF6E42;');

      // DOM contracts
      expect(html).toMatch(/<button\b[^>]*\bid="retry-btn"/i);
      expect(html).toContain('retryConnection()');
      expect(html).toContain("window.addEventListener('online'");

      // Safe area insets for notched mobile devices
      expect(html).toContain('env(safe-area-inset-top)');
      expect(html).toContain('env(safe-area-inset-bottom)');

      // Target redirection origins
      expect(html).toContain('https://provider.urbanassist.co.uk');
      expect(html).toContain('http://10.0.2.2:3001');
    });
  });
});
