import { describe, expect, it } from 'vitest';
import { userFacingError } from './user-error';

const FALLBACK = 'That did not work. Please try again.';

describe('userFacingError', () => {
  // The whole point: database text must never reach a user.
  it.each([
    'new row violates row-level security policy for table "bookings"',
    'duplicate key value violates unique constraint "bookings_short_code_key"',
    'null value in column "provider_id" of relation "bookings" violates not-null constraint',
    'permission denied for table payments',
    'PGRST116: JSON object requested, multiple (or no) rows returned',
  ])('never leaks %s', (dbText) => {
    const out = userFacingError(new Error(dbText), FALLBACK);

    expect(out).not.toContain('bookings');
    expect(out).not.toContain('constraint');
    expect(out).not.toContain('relation');
  });

  it('keeps copy we wrote ourselves', () => {
    expect(userFacingError(new Error('Pick a date before continuing.'), FALLBACK)).toBe(
      'Pick a date before continuing.',
    );
  });

  it('names causes the user can act on', () => {
    expect(userFacingError(new Error('Failed to fetch'), FALLBACK)).toMatch(/offline/i);
    expect(userFacingError(new Error('Too many requests'), FALLBACK)).toMatch(/too many/i);
    expect(userFacingError(new Error('permission denied for table x'), FALLBACK)).toMatch(
      /permission/i,
    );
  });

  it.each([[undefined], [null], [''], ['   '], [{}], [{ message: 123 }]])('falls back for %s', (v) => {
    expect(userFacingError(v, FALLBACK)).toBe(FALLBACK);
  });

  it('handles plain { message } objects consistently with Error instances', () => {
    expect(userFacingError({ message: 'Pick a date before continuing.' }, FALLBACK)).toBe(
      'Pick a date before continuing.',
    );
    expect(userFacingError({ message: 'Too many requests' }, FALLBACK)).toMatch(/too many/i);
    expect(
      userFacingError({ message: 'column "internal_fee_bps" does not exist' }, FALLBACK),
    ).toBe(FALLBACK);
  });

  it('never shows Stripe key or internal Stripe/runtime/DB errors', () => {
    expect(userFacingError(new Error('Expired API Key provided: sk_test_***8HWPg8'), FALLBACK)).toBe(FALLBACK);
    expect(userFacingError(new Error('No such account: acct_internal_123'), FALLBACK)).toBe(FALLBACK);
    expect(userFacingError(new Error('No such payment_intent: pi_123'), FALLBACK)).toBe(FALLBACK);
    expect(userFacingError(new Error("Cannot read properties of null (reading 'id')"), FALLBACK)).toBe(FALLBACK);
    expect(userFacingError(new Error('deadlock detected'), FALLBACK)).toBe(FALLBACK);
  });

  // A long message is database-shaped even without a keyword hit.
  it('falls back for anything long', () => {
    expect(userFacingError(new Error('x'.repeat(200)), FALLBACK)).toBe(FALLBACK);
  });
});
