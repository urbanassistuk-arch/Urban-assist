import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Split from adversarial-session-vault.test.ts when the vault moved to
// @urban-assist/native: this half audits the provider's own offline shell.
describe('Adversarial Challenge: Offline Fallback', () => {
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
