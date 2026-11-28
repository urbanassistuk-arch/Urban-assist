const FULL_UK_POSTCODE_RE = /^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/;
const OUTCODE_RE = /^[A-Z]{1,2}[0-9][A-Z0-9]?$/;
const AREA_RE = /^[A-Z]{1,2}$/;
const SINGLE_DIGIT_DISTRICT_RE = /^[A-Z]{1,2}[0-9]$/;
const TWO_DIGIT_DISTRICT_RE = /^[A-Z]{1,2}[0-9]{2}$/;
const SUB_DISTRICT_RE = /^[A-Z]{1,2}[0-9][A-Z]$/;

/** Uppercase and strip all whitespace. */
export function normalizePostcode(raw: string | null | undefined): string {
  return (raw ?? '').toUpperCase().replace(/\s+/g, '');
}

/**
 * Extract the UK postcode outcode from a full postcode or bare outcode.
 * Returns null for non-UK, area-only, or malformed strings.
 */
export function extractUkOutcode(raw: string | null | undefined): string | null {
  const pc = normalizePostcode(raw);
  if (!pc) return null;
  if (FULL_UK_POSTCODE_RE.test(pc)) return pc.slice(0, -3);
  if (OUTCODE_RE.test(pc)) return pc;
  return null;
}

function isMatcherPatternShape(pat: string): boolean {
  return (
    FULL_UK_POSTCODE_RE.test(pat) ||
    AREA_RE.test(pat) ||
    SINGLE_DIGIT_DISTRICT_RE.test(pat) ||
    TWO_DIGIT_DISTRICT_RE.test(pat) ||
    SUB_DISTRICT_RE.test(pat)
  );
}

/**
 * Boundary-safe UK postcode matcher. Mirrors public.postcode_matches_pattern in Postgres.
 * Prevents single-digit district bleed (e.g. PO1 matching PO14 or PO3 matching PO30).
 */
export function matchesPostcodePattern(
  postcode: string | null | undefined,
  pattern: string | null | undefined,
): boolean {
  const pc = normalizePostcode(postcode);
  const pat = normalizePostcode(pattern);
  if (!pc || !pat) return false;

  const outcode = extractUkOutcode(pc);
  if (!outcode) return false;

  if (FULL_UK_POSTCODE_RE.test(pat)) return pc === pat;
  if (AREA_RE.test(pat)) {
    return outcode.startsWith(pat) && /^[0-9]/.test(outcode.slice(pat.length));
  }
  if (SINGLE_DIGIT_DISTRICT_RE.test(pat)) {
    return (
      outcode === pat ||
      (outcode.startsWith(pat) && /^[A-Z]$/.test(outcode.slice(pat.length)))
    );
  }
  if (TWO_DIGIT_DISTRICT_RE.test(pat) || SUB_DISTRICT_RE.test(pat)) {
    return outcode === pat;
  }
  return false;
}

/**
 * Validates a postcode pattern for storage in provider_service_areas (2–8 chars
 * after whitespace removal, matching DB check constraint and matcher grammar).
 */
export function isValidPostcodePattern(pattern: string | null | undefined): boolean {
  const pat = normalizePostcode(pattern);
  if (pat.length < 2 || pat.length > 8) return false;
  return isMatcherPatternShape(pat);
}

/**
 * True when two valid UK postcode patterns overlap (e.g. admin filter "PO" vs
 * provider pattern "PO1", or "SW" vs "SW"). Non-UK / malformed patterns return false.
 */
export function postcodePatternsOverlap(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const na = normalizePostcode(a);
  const nb = normalizePostcode(b);
  if (!isMatcherPatternShape(na) || !isMatcherPatternShape(nb)) return false;
  if (na === nb) return true;
  return matchesPostcodePattern(na, nb) || matchesPostcodePattern(nb, na);
}
