import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

// PR4: segment resolution, fan-out into notifications, and service_role-only
// grants on the broadcast functions. Runs in CI against the seeded stack.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY || !SERVICE_KEY) return false;
  try {
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

describe.skipIf(!reachable)('admin broadcasts (PR4)', () => {
  let service: SupabaseClient;
  let anon: SupabaseClient;
  const created: string[] = [];

  beforeAll(() => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });

  afterAll(async () => {
    if (created.length) {
      await service.from('notifications').delete().eq('type', 'admin.message').in('payload->>broadcast_id', created);
      await service.from('admin_broadcasts').delete().in('id', created);
    }
  });

  it('resolves segments the same way the preview and the fan-out will use', async () => {
    const all = await service.rpc('admin_broadcast_recipients', { p_segment: {} });
    expect(all.error).toBeNull();
    const providers = await service.rpc('admin_broadcast_recipients', { p_segment: { role: 'provider' } });
    const customers = await service.rpc('admin_broadcast_recipients', { p_segment: { role: 'customer' } });
    expect(providers.data!.length + customers.data!.length).toBe(all.data!.length);

    const pending = await service.rpc('admin_broadcast_recipients', {
      p_segment: { role: 'provider', kyc_status: 'pending' },
    });
    expect(pending.data!.length).toBeLessThanOrEqual(providers.data!.length);

    const { data: blocked } = await service.from('profiles').select('id').eq('is_blocked', true);
    for (const b of blocked ?? []) expect(all.data).not.toContain(b.id);

    const nowhere = await service.rpc('admin_broadcast_recipients', { p_segment: { city: 'Nowhere-on-Sea' } });
    expect(nowhere.data).toEqual([]);
  });

  it('enqueues one admin.message per recipient, once', async () => {
    const segment = { role: 'provider', kyc_status: 'pending' };
    const { data: row, error } = await service
      .from('admin_broadcasts')
      .insert({ title: 'PR4 test', body: 'hello', link: '/documents', segment })
      .select('id')
      .single();
    if (error) throw error;
    created.push(row.id);

    const expected = await service.rpc('admin_broadcast_recipients', { p_segment: segment });
    const { data: count, error: enqErr } = await service.rpc('admin_enqueue_broadcast', {
      p_broadcast_id: row.id,
    });
    expect(enqErr).toBeNull();
    expect(count).toBe(expected.data!.length);

    const { data: rows } = await service
      .from('notifications')
      .select('profile_id, type, payload, delivery_status')
      .eq('type', 'admin.message')
      .eq('payload->>broadcast_id', row.id);
    expect(rows!.length).toBe(count);
    for (const n of rows ?? []) {
      expect(n.payload).toMatchObject({ title: 'PR4 test', body: 'hello', link: '/documents' });
      expect(n.delivery_status).toBe('pending');
    }

    const again = await service.rpc('admin_enqueue_broadcast', { p_broadcast_id: row.id });
    expect(again.error?.message).toMatch(/already_enqueued/);

    const { data: agg } = await service.rpc('admin_broadcast_delivery', { p_broadcast_ids: [row.id] });
    const total = (agg ?? []).reduce((s: number, a: { n: number }) => s + Number(a.n), 0);
    expect(total).toBe(count);
  });

  it('stays service_role only', async () => {
    for (const [fn, args] of [
      ['admin_broadcast_recipients', { p_segment: {} }],
      ['admin_enqueue_broadcast', { p_broadcast_id: crypto.randomUUID() }],
      ['admin_broadcast_delivery', { p_broadcast_ids: [] }],
    ] as const) {
      const { error } = await anon.rpc(fn, args as never);
      expect(error?.code, fn).toBe('42501');
    }
    const { error } = await anon.from('admin_broadcasts').select('id').limit(1);
    expect(error?.code).toBe('42501');
  });
});
