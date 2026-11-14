import { z } from 'zod';
import { UK_POSTCODE_RE } from './format';

export const ukPhoneE164 = z.string().regex(/^\+447\d{9}$/);
export const inPhoneE164 = z.string().regex(/^\+91[6-9]\d{9}$/);
export const emailSchema = z.string().email();
export const ukPostcodeSchema = z.string().regex(UK_POSTCODE_RE);

/** True for a canonical UUID (v1–v5, RFC 4122 variant). Route params only. */
export function isUuid(s: unknown): s is string {
  return (
    typeof s === 'string' &&
    // Canonical 8-4-4-4-12 hex, no version/variant pin: Postgres accepts any
    // layout and a future uuidv7() id must not 404.
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
  );
}

/**
 * Bounded pagination for list routes. parseInt never yields NaN/Infinity here
 * and limit caps at maxLimit (default 100) so `?limit=999999` cannot seq-scan
 * the table into a timeout.
 */
export function pageParams(
  searchParams: URLSearchParams,
  opts?: { maxLimit?: number; defaultLimit?: number },
): { limit: number; offset: number } {
  const maxLimit = opts?.maxLimit ?? 100;
  const defaultLimit = opts?.defaultLimit ?? 50;
  let limit = Number.parseInt(searchParams.get('limit') ?? String(defaultLimit), 10);
  if (!Number.isFinite(limit)) limit = defaultLimit;
  limit = Math.min(Math.max(1, limit), maxLimit);
  let offset = Number.parseInt(searchParams.get('offset') ?? '0', 10);
  if (!Number.isFinite(offset) || offset < 0) offset = 0;
  return { limit, offset };
}

/**
 * Strip characters that break PostgREST or() filter syntax (%, commas,
 * parens) and cap length. Moved from admin search/page.tsx so every .or()
 * call site shares one sanitizer.
 */
export function orSearchTerm(q: string): string {
  return q.replace(/[%,()]/g, '').slice(0, 100);
}

/** Normalise a UK or Indian mobile number to E.164. */
export function normaliseMobile(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, '');
  if (ukPhoneE164.safeParse(digits).success || inPhoneE164.safeParse(digits).success) return digits;
  if (/^447\d{9}$/.test(digits)) return `+${digits}`;
  if (/^07\d{9}$/.test(digits)) return `+44${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

/**
 * A redirect target that can only stay on this origin (audit #14). Rejects `//host`
 * and `/\host` (browsers read `\` as `/`), any backslash, and control characters —
 * browsers strip tab/CR/LF from URLs, so `/\t/evil.com` would become `//evil.com`.
 */
export function safeInternalPath(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  return /[\\\u0000-\u001f\u007f]/.test(raw) ? fallback : raw;
}
