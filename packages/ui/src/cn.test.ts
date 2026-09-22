import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { cn, SCALE_TEXT } from './cn';

const require = createRequire(import.meta.url);
// The preset is CJS and pulls no plugins at module scope, so a plain require is
// enough to read the tokens back out.
const preset = require('../tailwind-preset.cjs') as {
  theme: { extend: { fontSize: Record<string, string> } };
};

describe('cn', () => {
  it('knows every font-size token the preset defines', () => {
    // If this fails, someone added a scale token without adding it to
    // SCALE_TEXT — and tailwind-merge will silently delete that token wherever
    // a text-<color> follows it.
    expect([...SCALE_TEXT].sort()).toEqual(Object.keys(preset.theme.extend.fontSize).sort());
  });

  it('keeps a scale token when a text colour is merged after it', () => {
    // The Badge regression: base carries text-caption, the tone variant carries
    // text-on-accent. Stock twMerge dropped the size.
    const out = cn('text-caption font-medium', 'bg-accent text-on-accent');
    expect(out).toContain('text-caption');
    expect(out).toContain('text-on-accent');
  });

  it('still lets a later size token win over an earlier one', () => {
    expect(cn('text-caption', 'text-body')).toBe('text-body');
    expect(cn('text-sm', 'text-body-sm')).toBe('text-body-sm');
  });

  it('still lets a later colour win over an earlier one', () => {
    expect(cn('text-ink', 'text-muted')).toBe('text-muted');
  });
});
