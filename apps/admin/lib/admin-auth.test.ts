import { describe, expect, it } from 'vitest';
import {
  AUTH_FORBIDDEN,
  AUTH_MFA_REQUIRED,
  AUTH_UNAUTHORIZED,
  getAuthErrorStatus,
} from './admin-auth';

describe('getAuthErrorStatus', () => {
  it('exposes the canonical auth error codes', () => {
    expect(AUTH_UNAUTHORIZED).toBe('unauthorized');
    expect(AUTH_MFA_REQUIRED).toBe('mfa_required');
    expect(AUTH_FORBIDDEN).toBe('forbidden');
  });

  it.each([
    [new Error('unauthorized'), 401],
    [new Error('mfa_required'), 401],
    [new Error('forbidden'), 403],
    [new Error('boom'), null],
    ['mfa_required', 401],
  ])('maps %s to %s', (input, status) => {
    expect(getAuthErrorStatus(input)).toBe(status);
  });
});
