import { readFileSync } from 'node:fs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function fromLocalEnv(name: string): string | null {
  if (process.env[name]) return process.env[name] ?? null;

  try {
    const raw = readFileSync('apps/customer/.env.local', 'utf8');
    return raw.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim() ?? null;
  } catch {
    return null;
  }
}

/** Resolve the DB-test target and refuse every non-local Supabase host. */
export function localSupabaseUrl(): string {
  const raw = fromLocalEnv('NEXT_PUBLIC_SUPABASE_URL') ?? 'http://127.0.0.1:54321';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`[db tests] Refusing invalid Supabase URL: ${raw}`);
  }

  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `[db tests] Refusing non-local Supabase host ${url.hostname}. ` +
        'DB tests may only run against supabase start at 127.0.0.1/localhost.',
    );
  }

  return url.toString().replace(/\/$/, '');
}

export function localSupabaseEnv(name: string): string | null {
  return fromLocalEnv(name);
}

/** Fixed OTP for the seeded phones in supabase/config.toml [auth.sms.test_otp]. */
export const TEST_OTP = '123456';

// GoTrue answers a repeat OTP request for the same phone inside SMS_MAX_FREQUENCY (5s
// locally) with "For security purposes, you can only request this after N seconds", and
// its global OTP / sms_sent limiters (30 per window, keyed by source IP — one IP for every
// CI container) count every request, throttled ones included. Several *.db.test.ts suites
// sign in the same seeded provider in parallel, so a retry loop that ignores N and gives
// up early both wastes the shared budget and is the first to die. Honour N, add jitter so
// workers do not re-collide, and rethrow anything that is not a throttle immediately.
const THROTTLED = /only request this after|rate limit|too many requests/i;

function throttleSleepMs(message: string, attempt: number): number {
  const wait = /after (\d+) seconds/.exec(message);
  const base = wait ? (Number(wait[1]) + 1) * 1_000 : 1_100 * (attempt + 1);
  return base + Math.floor(Math.random() * 400);
}

type AuthResult = { error: { message: string } | null };

async function withThrottleBackoff(op: () => Promise<AuthResult>, attempts: number, sleep = sleepMs) {
  for (let i = 0; i < attempts; i++) {
    const { error } = await op();
    if (!error) return;
    if (!THROTTLED.test(error.message) || i === attempts - 1) throw error;
    await sleep(throttleSleepMs(error.message, i));
  }
}

function sleepMs(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

type OtpClient = {
  auth: {
    signInWithOtp: (args: { phone: string }) => Promise<AuthResult>;
    verifyOtp: (args: { phone: string; token: string; type: 'sms' }) => Promise<AuthResult>;
  };
};

/**
 * Sign a supabase-js client in as one of the seeded test phones via the fixed test OTP.
 * The one place DB suites should get an authenticated session; do not copy the loop.
 */
export async function signInWithTestOtp(
  client: OtpClient,
  phone: string,
  opts: { attempts?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<void> {
  const attempts = opts.attempts ?? 8;
  await withThrottleBackoff(() => client.auth.signInWithOtp({ phone }), attempts, opts.sleep);
  await withThrottleBackoff(
    () => client.auth.verifyOtp({ phone, token: TEST_OTP, type: 'sms' }),
    attempts,
    opts.sleep,
  );
}
