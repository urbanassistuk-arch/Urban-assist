import { describe, expect, it } from 'vitest';
import { ADMIN_ROLES_BY_PERMISSION } from '@urban-assist/domain/admin';
import { PERMISSION_LABELS, ROLES_BY_PERMISSION } from './admin-policy';

// The admin permission policy historically lived in two TS copies that could drift:
// this file's matrix (what the /staff UI shows and requireAdminPermission enforces)
// and the inline literal in domain admin-service.ts (what requirePermission enforces
// server-side for the service functions). A role added to one but not the other meant
// the UI promised access the API denied, or vice versa. This test fails until both
// agree; the SQL half of the triangle is pinned by
// packages/db/src/admin-permission-parity.db.test.ts.
describe('admin policy parity (admin-policy vs domain admin-service)', () => {
  it('covers exactly the same permission keys', () => {
    expect(Object.keys(ADMIN_ROLES_BY_PERMISSION).sort()).toEqual(
      Object.keys(PERMISSION_LABELS).sort(),
    );
  });

  it('grants every (permission -> roles) pair identically', () => {
    for (const [perm, roles] of Object.entries(ROLES_BY_PERMISSION)) {
      expect([...ADMIN_ROLES_BY_PERMISSION[perm]].sort()).toEqual([...roles].sort());
    }
  });
});
