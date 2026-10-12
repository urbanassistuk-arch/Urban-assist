import { describe, expect, it, vi } from 'vitest';

vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));

const { describeUserAgent, profilePatchFromInput } = await import('./admin-users');

describe('profilePatchFromInput', () => {
  it('requires a name, normalises UK mobiles to E.164 and treats blank phone as clearing it', () => {
    expect(profilePatchFromInput({ full_name: '  Alex Rivera ', phone: '07700 900001' })).toEqual({
      ok: true,
      patch: { full_name: 'Alex Rivera', phone: '+447700900001' },
    });
    expect(profilePatchFromInput({ full_name: 'Alex', phone: '' })).toEqual({ ok: true, patch: { full_name: 'Alex', phone: null } });
    expect(profilePatchFromInput({ full_name: 'Alex' })).toEqual({ ok: true, patch: { full_name: 'Alex' } });
  });

  it('rejects an empty name and an unparseable phone', () => {
    expect(profilePatchFromInput({ full_name: ' ', phone: '' }).ok).toBe(false);
    const bad = profilePatchFromInput({ full_name: 'Alex', phone: '12345' });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatch(/mobile/);
  });
});

describe('describeUserAgent', () => {
  it('names the browser and OS, falls back sanely', () => {
    expect(describeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari on iOS');
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(describeUserAgent(null)).toBe('Unknown device');
  });
});
