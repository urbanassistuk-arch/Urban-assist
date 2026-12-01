import { extractErrorMessage, userFacingError } from './user-error';

const SNAKE_CODE_RE = /^[a-z][a-z0-9_]{1,63}$/;

/**
 * Parses a required JSON request body, returning a 400 `{ error: 'invalid_json' }`
 * response instead of throwing a 500 or leaking V8 `SyntaxError.message`.
 */
export async function readJson(
  req: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, body: await req.json() };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: 'invalid_json' }, { status: 400 }),
    };
  }
}

/**
 * Parses an optional JSON request body. An empty body resolves to `{}` so
 * parameterless POST/DELETE callers keep working, while malformed JSON still
 * returns a 400 `{ error: 'invalid_json' }`.
 */
export async function readOptionalJson(
  req: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const raw = await req.text().catch(() => '');
  if (!raw.trim()) return { ok: true, body: {} };
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: 'invalid_json' }, { status: 400 }),
    };
  }
}

/**
 * Sanitises a caught error before sending it in an API JSON response.
 * Keeps explicit snake_case domain/auth/SQL-guard codes (e.g. `forbidden`,
 * `dbs_missing_or_expired`), optionally preserves safe prose when `allowProse`
 * is true, and collapses DB/Stripe/internal errors to `fallback`.
 */
export function safeRouteError(
  reason: unknown,
  fallback: string,
  opts?: { allowProse?: boolean },
): string {
  const raw = extractErrorMessage(reason).trim();
  if (!raw) return fallback;
  if (SNAKE_CODE_RE.test(raw)) return raw;
  if (opts?.allowProse) return userFacingError(raw, fallback);
  return fallback;
}
