// Lightweight Sentry envelope poster for Supabase Edge Functions (Deno).
// Zero SDK dependency, DSN-gated, PII-scrubbed, and bounded by AbortSignal.timeout.

const SENTRY_TIMEOUT_MS = 5_000;
const REDACTED = '[redacted]';

const SENSITIVE_KEY_RE =
  /authorization|cookie|api[-_]?key|secret|token|password|passwd|bearer|start[-_]?code|client[-_]?secret|signature|phone|email|post[-_]?code|address|line1|line2|full[-_]?name|first[-_]?name|last[-_]?name|sort[-_]?code|account[-_]?number|iban|national[-_]?insurance|utr|(^|[^a-z0-9])(lat|lng|lon|dob|otp|nino|city|ip)($|[^a-z0-9])/i;

const VALUE_PATTERNS: Array<[RegExp, string]> = [
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[jwt]'],
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{10,}\b/g, '[stripe-key]'],
  [/\bpi_[A-Za-z0-9]{6,}_secret_[A-Za-z0-9]{6,}\b/g, '[stripe-client-secret]'],
  [/\bwhsec_[A-Za-z0-9]{10,}\b/g, '[stripe-webhook-secret]'],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]'],
  [/(?:\+44\s?7\d{3}|\(?07\d{3}\)?)\s?\d{3}\s?\d{3}\b/g, '[phone]'],
  [/\+91[\s-]?[6-9]\d{4}[\s-]?\d{5}\b/g, '[phone]'],
  [/\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/gi, '[postcode]'],
];

function readEnv(name: string): string | undefined {
  const denoEnv = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } }).Deno?.env;
  if (denoEnv?.get) return denoEnv.get(name);
  const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return nodeEnv?.[name];
}

export function scrubEdgeString(input: string): string {
  let out = input;
  for (const [pattern, replacement] of VALUE_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function scrubEdgeValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return REDACTED;
  if (typeof value === 'string') return scrubEdgeString(value);
  if (Array.isArray(value)) return value.map((v) => scrubEdgeValue(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? REDACTED : scrubEdgeValue(v, depth + 1);
    }
    return out;
  }
  return value;
}

export interface ParsedDsn {
  dsn: string;
  publicKey: string;
  envelopeUrl: string;
}

export function parseSentryDsn(rawDsn: string | undefined): ParsedDsn | null {
  const trimmed = rawDsn?.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const publicKey = u.username;
    const segments = u.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!publicKey || !projectId) return null;
    const basePath = segments.length ? `/${segments.join('/')}` : '';
    return {
      dsn: trimmed,
      publicKey,
      envelopeUrl: `${u.protocol}//${u.host}${basePath}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

export function timedFetch(timeoutMs = 15_000): typeof fetch {
  return (input, init) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? typeof AbortSignal.any === 'function'
        ? AbortSignal.any([init.signal, timeoutSignal])
        : init.signal
      : timeoutSignal;
    return fetch(input, { ...init, signal });
  };
}

export interface EdgeSentryOptions {
  level?: 'fatal' | 'error' | 'warning' | 'info';
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  fingerprint?: string[];
  dsn?: string;
}

function formatEventId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

async function postEnvelope(
  fnName: string,
  payload: Record<string, unknown>,
  explicitDsn?: string,
): Promise<{ ok: boolean; skipped?: string }> {
  const parsed = parseSentryDsn(
    explicitDsn?.trim() || readEnv('SENTRY_DSN') || readEnv('NEXT_PUBLIC_SENTRY_DSN'),
  );
  if (!parsed) return { ok: true, skipped: 'not_configured' };

  const eventId = formatEventId();
  const sentAt = new Date().toISOString();
  const environment = readEnv('SENTRY_ENV') ?? readEnv('VERCEL_ENV') ?? 'production';

  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    environment,
    ...payload,
    tags: {
      runtime: 'supabase-edge',
      edge_function: fnName,
      ...((payload.tags as Record<string, string> | undefined) ?? {}),
    },
  };

  const envelope = [
    JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn: parsed.dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(scrubEdgeValue(event)),
  ].join('\n');

  try {
    const res = await fetch(parsed.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=urban-assist-edge/1.0`,
      },
      body: envelope,
      signal: AbortSignal.timeout(SENTRY_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error(`[${fnName}] Sentry envelope rejected: HTTP ${res.status}`);
      return { ok: false };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[${fnName}] Sentry envelope failed:`, err instanceof Error ? err.message : err);
    return { ok: false };
  }
}

export async function captureEdgeException(
  fnName: string,
  error: unknown,
  opts: EdgeSentryOptions = {},
): Promise<{ ok: boolean; skipped?: string }> {
  const errObj = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'unknown_edge_error');
  return postEnvelope(
    fnName,
    {
      level: opts.level ?? 'error',
      exception: {
        values: [
          {
            type: errObj.name || 'Error',
            value: scrubEdgeString(errObj.message || 'unknown_edge_error'),
          },
        ],
      },
      ...(opts.tags ? { tags: opts.tags } : {}),
      ...(opts.extra ? { extra: opts.extra } : {}),
      ...(opts.fingerprint ? { fingerprint: opts.fingerprint } : {}),
    },
    opts.dsn,
  );
}

export async function captureEdgeMessage(
  fnName: string,
  message: string,
  opts: EdgeSentryOptions = {},
): Promise<{ ok: boolean; skipped?: string }> {
  return postEnvelope(
    fnName,
    {
      level: opts.level ?? 'error',
      message: { formatted: scrubEdgeString(message) },
      ...(opts.tags ? { tags: opts.tags } : {}),
      ...(opts.extra ? { extra: opts.extra } : {}),
      ...(opts.fingerprint ? { fingerprint: opts.fingerprint } : {}),
    },
    opts.dsn,
  );
}
