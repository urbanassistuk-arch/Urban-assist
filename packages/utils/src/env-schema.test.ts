import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parseRuntimeEnv, validateRuntimeEnv } from './env-schema';

function baseRuntimeEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    ...overrides,
  };
}

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('runtime env schema', () => {
  it('accepts valid local runtime configuration', () => {
    const parsed = validateRuntimeEnv(
      baseRuntimeEnv({
        NEXT_PUBLIC_APP_ID: 'customer',
        NEXT_PUBLIC_VAT_RATE: '0.20',
      }),
      { app: 'customer' },
    );
    expect(parsed!.NEXT_PUBLIC_VAT_RATE).toBe(0.2);
  });

  it('fails fast on missing core Supabase runtime variables outside build phase', () => {
    expect(() => validateRuntimeEnv({}, { app: 'customer' })).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(() => validateRuntimeEnv({}, { app: 'customer' })).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it('logs instead of throwing when only non-core production variables are missing', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = baseRuntimeEnv({ NEXT_PUBLIC_APP_ID: 'customer', VERCEL_ENV: 'production' });
    expect(() => validateRuntimeEnv(env, { app: 'customer' })).not.toThrow();
    expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/RESEND_API_KEY|REVALIDATE_SECRET/));
    errorSpy.mockRestore();
  });

  it('skips runtime presence requirements during Next.js production build phase', () => {
    const result = parseRuntimeEnv(
      { NEXT_PHASE: 'phase-production-build' },
      { app: 'customer' },
    );
    expect(result.ok).toBe(true);
  });

  it('rejects mismatched NEXT_PUBLIC_APP_ID, invalid URLs, and out-of-range rates', () => {
    const res = parseRuntimeEnv(
      baseRuntimeEnv({
        NEXT_PUBLIC_APP_ID: 'provider',
        NEXT_PUBLIC_APP_URL: 'not-a-url',
        NEXT_PUBLIC_VAT_RATE: '1.5',
      }),
      { app: 'customer' },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join('\n')).toMatch(/NEXT_PUBLIC_APP_ID/);
      expect(res.errors.join('\n')).toMatch(/NEXT_PUBLIC_APP_URL/);
      expect(res.errors.join('\n')).toMatch(/NEXT_PUBLIC_VAT_RATE/);
    }
  });

  it('rejects partial Redis/Resend configuration and malformed Stripe or Firebase credentials', () => {
    const res = parseRuntimeEnv(
      baseRuntimeEnv({
        UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
        RESEND_API_KEY: 're_test_123',
        STRIPE_SECRET_KEY: 'invalid_prefix',
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'invalid_pk',
        STRIPE_WEBHOOK_SECRET: 'invalid_whsec',
        FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"only-one-field"}',
      }),
      { app: 'customer' },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const msg = res.errors.join('\n');
      expect(msg).toMatch(/UPSTASH_REDIS_REST_URL/);
      expect(msg).toMatch(/RESEND_FROM/);
      expect(msg).toMatch(/STRIPE_SECRET_KEY/);
      expect(msg).toMatch(/NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/);
      expect(msg).toMatch(/STRIPE_WEBHOOK_SECRET/);
      expect(msg).toMatch(/FIREBASE_SERVICE_ACCOUNT_JSON/);
    }
  });

  it('blocks supabase-demo service-role keys against hosted Supabase URLs while allowing localhost', () => {
    const demoKey = makeJwt({ iss: 'supabase-demo', role: 'service_role' });
    expect(
      parseRuntimeEnv(
        baseRuntimeEnv({
          NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
          SUPABASE_SERVICE_ROLE_KEY: demoKey,
        }),
        { app: 'customer' },
      ).ok,
    ).toBe(true);

    const hosted = parseRuntimeEnv(
      baseRuntimeEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://xouanfmyieodnqmmkuxi.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: demoKey,
      }),
      { app: 'customer' },
    );
    expect(hosted.ok).toBe(false);
  });

  it('enforces per-app hosted secret matrix when VERCEL_ENV=production without requiring unused cross-app secrets', () => {
    const prodCustomerMissing = parseRuntimeEnv(
      baseRuntimeEnv({ VERCEL_ENV: 'production' }),
      { app: 'customer' },
    );
    expect(prodCustomerMissing.ok).toBe(false);
    if (!prodCustomerMissing.ok) {
      const msg = prodCustomerMissing.errors.join('\n');
      expect(msg).toMatch(/STRIPE_WEBHOOK_SECRET/);
      expect(msg).toMatch(/REVALIDATE_SECRET/);
      expect(msg).not.toMatch(/CRON_SECRET/);
      expect(msg).not.toMatch(/NEXT_PUBLIC_ADMIN_APP_URL/);
    }

    const fullProdCustomer = parseRuntimeEnv(
      baseRuntimeEnv({
        VERCEL_ENV: 'production',
        NEXT_PUBLIC_APP_ID: 'customer',
        NEXT_PUBLIC_APP_URL: 'https://www.urbanassist.co.uk',
        NEXT_PUBLIC_PROVIDER_APP_URL: 'https://provider.urbanassist.co.uk',
        UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
        REVALIDATE_SECRET: 'rev',
        RESEND_API_KEY: 're_123',
        RESEND_FROM: 'Urban Assist <info@urbanassist.co.uk>',
        STRIPE_SECRET_KEY: 'sk_live_aaaaaaaaaaaa',
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_test',
        STRIPE_WEBHOOK_SECRET: 'whsec_bbbbbbbbbbbb',
      }),
      { app: 'customer' },
    );
    expect(fullProdCustomer.ok).toBe(true);

    const fullProdProvider = parseRuntimeEnv(
      baseRuntimeEnv({
        VERCEL_ENV: 'production',
        NEXT_PUBLIC_APP_ID: 'provider',
        NEXT_PUBLIC_APP_URL: 'https://provider.urbanassist.co.uk',
        UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
        RESEND_API_KEY: 're_123',
        RESEND_FROM: 'Urban Assist <info@urbanassist.co.uk>',
        STRIPE_SECRET_KEY: 'sk_live_aaaaaaaaaaaa',
      }),
      { app: 'provider' },
    );
    expect(fullProdProvider.ok).toBe(true);

    const prodAdminMissingCron = parseRuntimeEnv(
      baseRuntimeEnv({
        VERCEL_ENV: 'production',
        NEXT_PUBLIC_APP_ID: 'admin',
        NEXT_PUBLIC_APP_URL: 'https://admin.urbanassist.co.uk',
        NEXT_PUBLIC_PROVIDER_APP_URL: 'https://provider.urbanassist.co.uk',
        UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
        REVALIDATE_SECRET: 'rev',
        RESEND_API_KEY: 're_123',
        RESEND_FROM: 'Urban Assist <info@urbanassist.co.uk>',
        STRIPE_SECRET_KEY: 'sk_live_aaaaaaaaaaaa',
      }),
      { app: 'admin' },
    );
    expect(prodAdminMissingCron.ok).toBe(false);
    if (!prodAdminMissingCron.ok) {
      expect(prodAdminMissingCron.errors.join('\n')).toMatch(/CRON_SECRET/);
    }

    const fullProdAdmin = parseRuntimeEnv(
      baseRuntimeEnv({
        VERCEL_ENV: 'production',
        NEXT_PUBLIC_APP_ID: 'admin',
        NEXT_PUBLIC_APP_URL: 'https://admin.urbanassist.co.uk',
        NEXT_PUBLIC_PROVIDER_APP_URL: 'https://provider.urbanassist.co.uk',
        UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'tok',
        REVALIDATE_SECRET: 'rev',
        RESEND_API_KEY: 're_123',
        RESEND_FROM: 'Urban Assist <info@urbanassist.co.uk>',
        STRIPE_SECRET_KEY: 'sk_live_aaaaaaaaaaaa',
        CRON_SECRET: 'cron',
      }),
      { app: 'admin' },
    );
    expect(fullProdAdmin.ok).toBe(true);
  });

  it('rejects non-boolean strings for boolean feature flags', () => {
    const res = parseRuntimeEnv(
      baseRuntimeEnv({
        TRUST_CLOUDFLARE_CLIENT_IP: 'yes',
        TYPESAFE_DPA_ACKNOWLEDGED: '1',
      }),
      { app: 'customer' },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      const msg = res.errors.join('\n');
      expect(msg).toMatch(/TRUST_CLOUDFLARE_CLIENT_IP/);
      expect(msg).toMatch(/TYPESAFE_DPA_ACKNOWLEDGED/);
    }
  });

  it('keeps root .env.example complete with all documented runtime, edge, CI, mobile, and load keys', () => {
    const raw = readFileSync('.env.example', 'utf8');
    const documented = new Set<string>();
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([A-Z][A-Z0-9_]+)=/);
      if (m) documented.add(m[1]);
    }

    const requiredDocumentedKeys = [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SUPABASE_URL',
      'EDGE_FUNCTION_SECRET',
      'STRIPE_SECRET_KEY',
      'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
      'STRIPE_WEBHOOK_SECRET',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
      'RESEND_API_KEY',
      'RESEND_FROM',
      'CRON_SECRET',
      'REVALIDATE_SECRET',
      'TRUST_CLOUDFLARE_CLIENT_IP',
      'NEXT_PUBLIC_APP_ID',
      'NEXT_PUBLIC_APP_URL',
      'NEXT_PUBLIC_PROVIDER_APP_URL',
      'NEXT_PUBLIC_ADMIN_APP_URL',
      'ADMIN_APP_URL',
      'CUSTOMER_APP_URL',
      'NEXT_PUBLIC_CUSTOMER_APP_URL',
      'NEXT_PUBLIC_SITE_URL',
      'NEXT_PUBLIC_PAYMENT_ELEMENT',
      'NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH',
      'NEXT_PUBLIC_COVERAGE_GATE',
      'NEXT_PUBLIC_APP_VERSION',
      'NEXT_PUBLIC_BUILD_TIME',
      'NEXT_PUBLIC_SUPPORT_PHONE',
      'NEXT_PUBLIC_SUPPORT_WHATSAPP',
      'SENTRY_RELEASE',
      'NEXT_PUBLIC_SENTRY_RELEASE',
      'TWILIO_ACCOUNT_SID',
      'TWILIO_MESSAGE_SERVICE_SID',
      'TWILIO_AUTH_TOKEN',
      'CAPACITOR_ENV',
      'UA_KEYSTORE_PATH',
      'UA_CUSTOMER_KEYSTORE_PATH',
      'LOAD_TARGET_ORIGIN',
      'VERCEL_ENV',
    ];

    for (const key of requiredDocumentedKeys) {
      expect(documented.has(key), `missing ${key} from .env.example`).toBe(true);
    }
    expect(documented.size).toBeGreaterThanOrEqual(95);
  });
});
