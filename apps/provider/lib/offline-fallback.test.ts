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

    // android/app/src/main/assets/public is gitignored: `cap sync` generates it
    // from webDir ('public'). A clean checkout (CI) has no native copy. No
    // skip here — CI fails on any skipped test — so each branch asserts
    // something real: after a sync the copy must match (a forgotten `cap sync`
    // would ship a stale page); without one, the absence must be the
    // by-design gitignore, not a deleted asset folder.
    const synced = fs.existsSync(nativeAssetPath);

    it('verifies offline.html exists in web public', () => {
      expect(fs.existsSync(publicPath)).toBe(true);
    });

    it('native offline.html is the cap sync copy of public (or not synced, by design)', () => {
      if (synced) {
        expect(fs.readFileSync(nativeAssetPath, 'utf8')).toBe(fs.readFileSync(publicPath, 'utf8'));
        return;
      }
      const ignore = fs.readFileSync(path.resolve(__dirname, '../android/.gitignore'), 'utf8');
      expect(ignore.split(/\r?\n/)).toContain('app/src/main/assets/public');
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
