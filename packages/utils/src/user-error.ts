/**
 * Turns a thrown value into something safe to show a user.
 *
 * The rule is inverted from the usual "sanitise known-bad" approach: nothing
 * reaches the UI unless it was put there deliberately. Supabase and Postgres
 * errors carry table names, column names, policy names and constraint names —
 * `new row violates row-level security policy for table "bookings"` is a
 * schema disclosure, and it is also meaningless to the person reading it.
 *
 * Route-level code throws `new Error('...')` with copy meant for humans; those
 * come through untouched via ALLOWED. Everything else collapses to `fallback`.
 */

// Anything that looks like it came out of the database layer rather than out of
// our own `throw new Error('Pick a date first')`.
const DB_SHAPED =
  /row-level security|violates|constraint|relation |column |duplicate key|permission denied|does not exist|invalid input|schema cache|unexpected token|unexpected end of|econnrefused|econnreset|etimedout|enotfound|eai_again|socket hang up|sqlstate|JWT|PGRST|supabase|postgres|syntax error|null value in|deadlock|statement timeout|could not serialize|value too long for type|invalid byte sequence|division by zero|cannot read propert|is not a function|\b(?:TypeError|ReferenceError|RangeError|SyntaxError):|api key|sk_(test|live)_|stripe|no such (?:account|customer|payment_intent|transfer|charge|refund|setup_intent|payout|bank_account)|insufficient funds|\b(?:acct|pi|pm|re|tr|ch|cs|ca|ba|card|cus)_[A-Za-z0-9]+/i;

/** Causes worth naming, because the user can act on them. */
function knownCause(message: string): string | null {
  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return 'You appear to be offline. Check your connection and try again.';
  }
  if (/too many|rate limit|429/i.test(message)) {
    return 'Too many attempts. Wait a few minutes and try again.';
  }
  if (/row-level security|permission denied|not authorized|forbidden|JWT/i.test(message)) {
    return 'You do not have permission to do that. Try signing in again.';
  }
  return null;
}

export function extractErrorMessage(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  if (
    typeof reason === 'object' &&
    reason !== null &&
    'message' in reason &&
    typeof (reason as { message?: unknown }).message === 'string'
  ) {
    return (reason as { message: string }).message;
  }
  if (typeof reason === 'string') return reason;
  return '';
}

export function userFacingError(reason: unknown, fallback: string): string {
  const message = extractErrorMessage(reason);
  if (!message.trim()) return fallback;

  const known = knownCause(message);
  if (known) return known;

  // Our own thrown copy is short, prose-shaped and mentions nothing from the
  // schema. Anything failing either test is database text.
  const looksLikeOurCopy = message.length <= 140 && !DB_SHAPED.test(message);
  return looksLikeOurCopy ? message : fallback;
}
