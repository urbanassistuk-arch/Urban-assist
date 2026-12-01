import { z } from 'zod';

export type AppId = 'customer' | 'provider' | 'admin';

const trimmedOptional = z.preprocess((v) => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s === '' ? undefined : s;
}, z.string().optional());

const optionalUrl = z.preprocess((v) => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s === '' ? undefined : s;
}, z.string().url().optional());

const optionalUnitRate = z.preprocess((v) => {
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  const s = String(v).trim();
  return s === '' ? undefined : Number(s);
}, z.number().finite().min(0).max(1).optional());

const optionalBooleanFlag = z.preprocess((v) => {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s === '' ? undefined : s;
}, z.enum(['true', 'false']).optional());

const RuntimeEnvShape = z.object({
  NEXT_PUBLIC_APP_ID: z.preprocess((v) => {
    if (typeof v !== 'string') return undefined;
    const s = v.trim();
    return s === '' ? undefined : s;
  }, z.enum(['customer', 'provider', 'admin']).optional()),
  NEXT_PUBLIC_SUPABASE_URL: optionalUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: trimmedOptional,
  SUPABASE_SERVICE_ROLE_KEY: trimmedOptional,

  NEXT_PUBLIC_APP_URL: optionalUrl,
  NEXT_PUBLIC_PROVIDER_APP_URL: optionalUrl,
  NEXT_PUBLIC_ADMIN_APP_URL: optionalUrl,
  NEXT_PUBLIC_CUSTOMER_APP_URL: optionalUrl,
  NEXT_PUBLIC_SITE_URL: optionalUrl,
  CUSTOMER_APP_URL: optionalUrl,
  ADMIN_APP_URL: optionalUrl,

  STRIPE_SECRET_KEY: trimmedOptional,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: trimmedOptional,
  STRIPE_WEBHOOK_SECRET: trimmedOptional,
  STRIPE_CONNECT_CLIENT_ID: trimmedOptional,
  NEXT_PUBLIC_PAYMENT_ELEMENT: trimmedOptional,

  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: trimmedOptional,

  RESEND_API_KEY: trimmedOptional,
  RESEND_FROM: trimmedOptional,
  SUPPORT_EMAIL_TO: trimmedOptional,

  CRON_SECRET: trimmedOptional,
  REVALIDATE_SECRET: trimmedOptional,
  TRUST_CLOUDFLARE_CLIENT_IP: optionalBooleanFlag,

  FIREBASE_SERVICE_ACCOUNT_JSON: trimmedOptional,
  NEXT_PUBLIC_FIREBASE_API_KEY: trimmedOptional,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: trimmedOptional,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: trimmedOptional,
  NEXT_PUBLIC_FIREBASE_APP_ID: trimmedOptional,
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: trimmedOptional,

  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: trimmedOptional,
  POSTCODE_LOOKUP_API_KEY: trimmedOptional,
  NEXT_PUBLIC_DEFAULT_CURRENCY: trimmedOptional,
  NEXT_PUBLIC_VAT_RATE: optionalUnitRate,
  NEXT_PUBLIC_COVERAGE_GATE: trimmedOptional,
  NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH: optionalBooleanFlag,
  NEXT_PUBLIC_APP_VERSION: trimmedOptional,
  NEXT_PUBLIC_BUILD_TIME: trimmedOptional,
  NEXT_PUBLIC_SUPPORT_PHONE: trimmedOptional,
  NEXT_PUBLIC_SUPPORT_WHATSAPP: trimmedOptional,

  SENTRY_DSN: optionalUrl,
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
  SENTRY_ENV: trimmedOptional,
  NEXT_PUBLIC_SENTRY_ENV: trimmedOptional,
  SENTRY_RELEASE: trimmedOptional,
  NEXT_PUBLIC_SENTRY_RELEASE: trimmedOptional,
  SENTRY_TRACES_SAMPLE_RATE: optionalUnitRate,
  NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: optionalUnitRate,
  SENTRY_ORG: trimmedOptional,
  SENTRY_PROJECT: trimmedOptional,
  SENTRY_AUTH_TOKEN: trimmedOptional,

  TWILIO_AUTH_TOKEN: trimmedOptional,
  TWILIO_ACCOUNT_SID: trimmedOptional,
  TWILIO_MESSAGE_SERVICE_SID: trimmedOptional,
  CALL_BRIDGE_NUMBER: trimmedOptional,
  TWILIO_VOICE_WEBHOOK_URL: optionalUrl,
  NEXT_PUBLIC_CALL_BRIDGE_NUMBER: trimmedOptional,

  TYPESAFE_API_KEY: trimmedOptional,
  TYPESAFE_DPA_ACKNOWLEDGED: optionalBooleanFlag,
  SUPPORT_NOTIFICATION_WEBHOOK: optionalUrl,

  NEXT_PHASE: trimmedOptional,
  VERCEL: trimmedOptional,
  VERCEL_ENV: trimmedOptional,
  VERCEL_GIT_COMMIT_SHA: trimmedOptional,
  CI: trimmedOptional,
});

function isLocalSupabaseHost(urlString: string): boolean {
  try {
    const host = new URL(urlString).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

function decodeJwtIssuer(token: string): string | undefined {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return undefined;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(globalThis.atob(padded)) as { iss?: unknown };
    return typeof json.iss === 'string' ? json.iss : undefined;
  } catch {
    return undefined;
  }
}

export interface ValidateEnvOptions {
  app: AppId;
}

export type RuntimeEnvValidationResult =
  | { ok: true; data: z.infer<typeof RuntimeEnvShape> }
  | { ok: false; errors: string[] };

export function parseRuntimeEnv(
  env: Record<string, string | undefined>,
  options: ValidateEnvOptions,
): RuntimeEnvValidationResult {
  const errors: string[] = [];
  const parsed = RuntimeEnvShape.safeParse(env);

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'env';
      errors.push(`${key}: ${issue.message}`);
    }
  }

  const readTrimmed = (k: keyof typeof RuntimeEnvShape.shape): string | undefined => {
    const raw = env[k];
    if (typeof raw !== 'string') return undefined;
    const s = raw.trim();
    return s === '' ? undefined : s;
  };

  const d = (parsed.success
    ? parsed.data
    : Object.fromEntries(
        (Object.keys(RuntimeEnvShape.shape) as Array<keyof typeof RuntimeEnvShape.shape>).map((k) => [
          k,
          readTrimmed(k),
        ]),
      )) as z.infer<typeof RuntimeEnvShape>;

  const isBuildPhase = d.NEXT_PHASE === 'phase-production-build';
  const isVercelProd = d.VERCEL_ENV === 'production';

  if (d.NEXT_PUBLIC_APP_ID && d.NEXT_PUBLIC_APP_ID !== options.app) {
    errors.push(
      `NEXT_PUBLIC_APP_ID is "${d.NEXT_PUBLIC_APP_ID}" but this app is "${options.app}"`,
    );
  }

  if (Boolean(d.UPSTASH_REDIS_REST_URL) !== Boolean(d.UPSTASH_REDIS_REST_TOKEN)) {
    errors.push('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must both be set together');
  }

  if (d.RESEND_API_KEY && !d.RESEND_FROM) {
    errors.push('RESEND_FROM is required when RESEND_API_KEY is set');
  }

  if (d.STRIPE_SECRET_KEY && !/^(sk|rk)_/.test(d.STRIPE_SECRET_KEY)) {
    errors.push('STRIPE_SECRET_KEY must start with sk_ or rk_');
  }

  if (d.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && !d.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith('pk_')) {
    errors.push('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY must start with pk_');
  }

  if (d.STRIPE_WEBHOOK_SECRET && !d.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')) {
    errors.push('STRIPE_WEBHOOK_SECRET must start with whsec_');
  }

  if (d.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const sa = JSON.parse(d.FIREBASE_SERVICE_ACCOUNT_JSON) as Record<string, unknown>;
      if (!sa?.project_id || !sa?.client_email || !sa?.private_key) {
        errors.push('FIREBASE_SERVICE_ACCOUNT_JSON must contain project_id, client_email, and private_key');
      }
    } catch {
      errors.push('FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON');
    }
  }

  if (
    d.NEXT_PUBLIC_SUPABASE_URL &&
    d.SUPABASE_SERVICE_ROLE_KEY &&
    !isLocalSupabaseHost(d.NEXT_PUBLIC_SUPABASE_URL) &&
    decodeJwtIssuer(d.SUPABASE_SERVICE_ROLE_KEY) === 'supabase-demo'
  ) {
    errors.push(
      'SUPABASE_SERVICE_ROLE_KEY is the supabase-demo key while NEXT_PUBLIC_SUPABASE_URL points to a non-local host',
    );
  }

  if (!isBuildPhase) {
    for (const key of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'] as const) {
      if (!d[key]) errors.push(`Missing required runtime environment variable: ${key}`);
    }

    if (isVercelProd) {
      const prodRequired: Array<keyof typeof d> = [
        'NEXT_PUBLIC_APP_URL',
        'UPSTASH_REDIS_REST_URL',
        'UPSTASH_REDIS_REST_TOKEN',
        'RESEND_API_KEY',
        'RESEND_FROM',
      ];
      if (options.app === 'customer') {
        prodRequired.push(
          'NEXT_PUBLIC_PROVIDER_APP_URL',
          'REVALIDATE_SECRET',
          'STRIPE_SECRET_KEY',
          'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY',
          'STRIPE_WEBHOOK_SECRET',
        );
      } else if (options.app === 'provider') {
        prodRequired.push('STRIPE_SECRET_KEY');
      } else if (options.app === 'admin') {
        prodRequired.push(
          'NEXT_PUBLIC_PROVIDER_APP_URL',
          'REVALIDATE_SECRET',
          'STRIPE_SECRET_KEY',
          'CRON_SECRET',
        );
      }

      for (const key of prodRequired) {
        if (!d[key]) errors.push(`Missing required production environment variable (${options.app}): ${String(key)}`);
      }
    }
  }

  return errors.length ? { ok: false, errors } : { ok: true, data: d };
}

const CORE_VARS = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

/**
 * Validates environment configuration at server startup. Throws only when a core
 * Supabase variable is missing (nothing works without them); every other problem
 * is logged loudly so a missing optional secret on one Vercel project cannot take
 * the whole app down at boot.
 */
export function validateRuntimeEnv(
  env: Record<string, string | undefined>,
  options: ValidateEnvOptions,
): z.infer<typeof RuntimeEnvShape> | undefined {
  const result = parseRuntimeEnv(env, options);
  if (result.ok) return result.data;
  const message = `[env:${options.app}] Invalid environment configuration:\n- ${result.errors.join('\n- ')}`;
  if (result.errors.some((e) => CORE_VARS.some((key) => e.includes(key)))) {
    throw new Error(message);
  }
  console.error(message);
  return undefined;
}
