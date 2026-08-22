import { describe, expect, it } from 'vitest';
import { isProviderRoleAllowed } from './auth-login';

describe('isProviderRoleAllowed', () => {
  it.each([
    [undefined, true],
    [null, true],
    ['', true],
    ['provider', true],
    ['customer', false],
    ['admin', false],
    ['anything-else', false],
  ])('role %j → %j', (role, expected) => {
    expect(isProviderRoleAllowed(role as string | null | undefined)).toBe(expected);
  });
});
