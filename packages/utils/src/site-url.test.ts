import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminAppUrl, customerAppUrl, providerAppUrl } from './site-url';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('site-url', () => {
  it('prefers the env value and strips a trailing slash', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.urbanassist.co.uk/');
    vi.stubEnv('NEXT_PUBLIC_PROVIDER_APP_URL', 'https://provider.urbanassist.co.uk/');
    vi.stubEnv('NEXT_PUBLIC_ADMIN_APP_URL', 'https://admin.urbanassist.co.uk/');
    expect(customerAppUrl()).toBe('https://www.urbanassist.co.uk');
    expect(providerAppUrl()).toBe('https://provider.urbanassist.co.uk');
    expect(adminAppUrl()).toBe('https://admin.urbanassist.co.uk');
  });

  it('falls back to localhost outside production (dev/test)', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PROVIDER_APP_URL', '');
    vi.stubEnv('NEXT_PUBLIC_ADMIN_APP_URL', '');
    expect(customerAppUrl()).toBe('http://localhost:3000');
    expect(providerAppUrl()).toBe('http://localhost:3001');
    expect(adminAppUrl()).toBe('http://localhost:3002');
  });

  it('fails loudly in production instead of baking localhost into shipped HTML', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PROVIDER_APP_URL', '');
    expect(() => customerAppUrl()).toThrow('NEXT_PUBLIC_APP_URL');
    expect(() => providerAppUrl()).toThrow('NEXT_PUBLIC_PROVIDER_APP_URL');
  });
});
