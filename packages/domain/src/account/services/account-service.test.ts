import { describe, expect, it, vi } from 'vitest';
import { deleteUserAccount } from './account-service';

function makeAdminMock(opts: {
  rpcResult?: { data: unknown; error: { message: string } | null };
  deleteUserResult?: { error: { message: string } | null };
  filesByBucket?: Record<string, { name: string }[]>;
}) {
  const rpc = vi.fn(async () => opts.rpcResult ?? { data: { ok: true }, error: null });
  const deleteUser = vi.fn(async () => opts.deleteUserResult ?? { error: null });
  const remove = vi.fn(async () => ({ error: null }));
  const list = vi.fn(async (_prefix: string) => ({
    data: [],
  }));
  const from = vi.fn((bucket: string) => ({
    list: vi.fn(async () => ({ data: opts.filesByBucket?.[bucket] ?? [] })),
    remove,
  }));

  return {
    client: {
      rpc,
      storage: { from },
      auth: { admin: { deleteUser } },
    } as any,
    rpc,
    deleteUser,
    remove,
    list,
    from,
  };
}

describe('deleteUserAccount', () => {
  it('blocks deletion and skips storage/auth removal when the anonymise RPC refuses', async () => {
    const admin = makeAdminMock({
      rpcResult: {
        data: { ok: false, reason: 'You have an active booking.' },
        error: null,
      },
    });

    const result = await deleteUserAccount({} as any, admin.client, 'user-1');

    expect(result).toEqual({ ok: false, reason: 'You have an active booking.' });
    expect(admin.rpc).toHaveBeenCalledWith('anonymise_user_account', { p_user_id: 'user-1' });
    expect(admin.from).not.toHaveBeenCalled();
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it('hides RPC error text from the user and does not delete the auth user', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const admin = makeAdminMock({
      rpcResult: { data: null, error: { message: 'relation "public.bookings" violates constraint' } },
    });

    const result = await deleteUserAccount({} as any, admin.client, 'user-2');

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/relation|constraint|public\./);
    errorSpy.mockRestore();
    expect(admin.deleteUser).not.toHaveBeenCalled();
  });

  it('anonymises first, removes user storage files, and deletes the auth user', async () => {
    const admin = makeAdminMock({
      filesByBucket: {
        avatars: [{ name: 'avatar.webp' }],
        provider_documents: [{ name: 'id.pdf' }, { name: 'dbs.pdf' }],
      },
    });

    const result = await deleteUserAccount({} as any, admin.client, 'user-3');

    expect(result).toEqual({ ok: true });
    expect(admin.rpc).toHaveBeenCalledWith('anonymise_user_account', { p_user_id: 'user-3' });
    expect(admin.remove).toHaveBeenCalledWith(['user-3/avatar.webp']);
    expect(admin.remove).toHaveBeenCalledWith(['user-3/id.pdf', 'user-3/dbs.pdf']);
    expect(admin.deleteUser).toHaveBeenCalledWith('user-3');
  });

  it('returns the auth deletion error when deleteUser fails after anonymisation', async () => {
    const admin = makeAdminMock({
      deleteUserResult: { error: { message: 'auth_delete_failed' } },
    });

    const result = await deleteUserAccount({} as any, admin.client, 'user-4');

    expect(result).toEqual({ ok: false, reason: 'auth_delete_failed' });
  });
});
