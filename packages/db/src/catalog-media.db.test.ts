import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// PR5: the service-media bucket is written only by the service role and read
// publicly; service_subcategories.is_active exists and is anon-readable so the
// customer tree can filter on it.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');
const PROVIDER_PHONE = '447700900001';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

describe.skipIf(!reachable)('service-media bucket + catalogue columns (PR5)', () => {
  let anon: SupabaseClient;
  let authed: SupabaseClient;
  let service: SupabaseClient;
  const uploaded: string[] = [];

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
    authed = createClient(LOCAL_URL, ANON_KEY!, opts);
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    await signInWithTestOtp(authed, PROVIDER_PHONE);
  });

  afterAll(async () => {
    if (uploaded.length) await service.storage.from('service-media').remove(uploaded);
    await authed?.auth.signOut({ scope: 'local' }).catch(() => {});
  });

  it('only the service role can write; everyone can read', async () => {
    const path = `category/pr5-test/${Date.now()}.png`;
    const anonUp = await anon.storage.from('service-media').upload(`${path}-anon`, PNG, { contentType: 'image/png' });
    expect(anonUp.error).not.toBeNull();
    const authedUp = await authed.storage.from('service-media').upload(`${path}-authed`, PNG, { contentType: 'image/png' });
    expect(authedUp.error).not.toBeNull();

    const ok = await service.storage.from('service-media').upload(path, PNG, { contentType: 'image/png' });
    expect(ok.error).toBeNull();
    uploaded.push(path);

    const url = service.storage.from('service-media').getPublicUrl(path).data.publicUrl;
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
  });

  it('rejects non-image MIME types at the bucket', async () => {
    const res = await service.storage
      .from('service-media')
      .upload(`category/pr5-test/${Date.now()}.html`, new Blob(['<h1>x</h1>'], { type: 'text/html' }), {
        contentType: 'text/html',
      });
    expect(res.error?.message ?? '').toMatch(/mime/i);
  });

  it('exposes is_active and image_url on the catalogue tables to anon reads', async () => {
    const subs = await anon.from('service_subcategories').select('id, is_active, image_url').limit(1);
    expect(subs.error).toBeNull();
    const cats = await anon.from('service_categories').select('id, image_url').limit(1);
    expect(cats.error).toBeNull();
    const skus = await anon.from('service_skus').select('id, image_url').limit(1);
    expect(skus.error).toBeNull();
    // Still read-only for clients (202608020006).
    const upd = await authed.from('service_subcategories').update({ is_active: false }).eq('id', subs.data?.[0]?.id ?? '').select('id');
    if (upd.error) expect(upd.error.code).toBe('42501');
    else expect(upd.data).toEqual([]);
  });
});
