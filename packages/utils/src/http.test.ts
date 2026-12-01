import { describe, expect, it } from 'vitest';
import { readJson, readOptionalJson, safeRouteError } from './http';

describe('readJson', () => {
  it('parses valid JSON bodies including null', async () => {
    const req = new Request('http://local/test', {
      method: 'POST',
      body: JSON.stringify({ hello: 'world' }),
    });
    expect(await readJson(req)).toEqual({ ok: true, body: { hello: 'world' } });

    const nullReq = new Request('http://local/test', {
      method: 'POST',
      body: 'null',
    });
    expect(await readJson(nullReq)).toEqual({ ok: true, body: null });
  });

  it('returns 400 invalid_json on malformed JSON without leaking SyntaxError text', async () => {
    const req = new Request('http://local/test', {
      method: 'POST',
      body: '{bad json',
    });
    const res = await readJson(req);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.response.status).toBe(400);
      await expect(res.response.json()).resolves.toEqual({ error: 'invalid_json' });
    }
  });
});

describe('readOptionalJson', () => {
  it('returns empty object when body is absent or whitespace', async () => {
    const emptyReq = new Request('http://local/test', { method: 'POST' });
    expect(await readOptionalJson(emptyReq)).toEqual({ ok: true, body: {} });
  });

  it('returns 400 invalid_json on non-empty malformed JSON', async () => {
    const req = new Request('http://local/test', { method: 'POST', body: '{bad' });
    const res = await readOptionalJson(req);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.response.status).toBe(400);
      await expect(res.response.json()).resolves.toEqual({ error: 'invalid_json' });
    }
  });
});

describe('safeRouteError', () => {
  it.each([
    'forbidden',
    'unauthorized',
    'mfa_required',
    'dbs_missing_or_expired',
    'invalid_start_code',
    'booking_not_found',
  ])('preserves snake_case domain code %s', (code) => {
    expect(safeRouteError(new Error(code), 'fallback')).toBe(code);
    expect(safeRouteError({ message: code }, 'fallback')).toBe(code);
  });

  it.each([
    'new row violates row-level security policy for table "bookings"',
    'column "foo" does not exist',
    'PGRST116: JSON object requested, multiple (or no) rows returned',
    'Unexpected token } in JSON at position 1',
    'Expired API Key provided: sk_test_123',
    'invalid input syntax for type uuid: "abc"',
    'No such payment_intent: pi_123',
  ])('collapses internal/DB text "%s" to fallback', (raw) => {
    expect(safeRouteError(new Error(raw), 'operation_failed')).toBe('operation_failed');
    expect(safeRouteError({ message: raw }, 'operation_failed')).toBe('operation_failed');
  });

  it('allows safe prose only when allowProse is enabled, still blocking DB text', () => {
    expect(
      safeRouteError(
        new Error('Complete Plumbing training before accepting Plumbing jobs.'),
        'failed',
        { allowProse: true },
      ),
    ).toBe('Complete Plumbing training before accepting Plumbing jobs.');
    expect(
      safeRouteError(
        new Error('column "foo" does not exist'),
        'failed',
        { allowProse: true },
      ),
    ).toBe('failed');
    expect(
      safeRouteError(
        new Error('No such account: acct_12345'),
        'failed',
        { allowProse: true },
      ),
    ).toBe('failed');
  });
});
