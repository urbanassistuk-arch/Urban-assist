// Server-only (node:crypto) — deliberately NOT in the index barrel, which client
// components import. Use via '@urban-assist/utils/bearer'.
import { timingSafeEqual } from 'node:crypto';

/**
 * Constant-time check of `Authorization: Bearer <secret>` (audit #18). A plain `!==`
 * returns at the first differing byte, which leaks the secret's prefix through timing.
 * False when the secret is unset, so a missing env var never authorises everyone.
 */
export function bearerMatches(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret) return false;
  const given = Buffer.from(header ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
