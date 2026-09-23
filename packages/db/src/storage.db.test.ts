import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';

const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

const PROVIDER_A_PHONE = '447700900001';
const PROVIDER_B_PHONE = '447700900002';
const TEST_OTP = '123456';
const RUN = Math.floor(Math.random() * 1e6).toString().padStart(6, '0');

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY) return false;
  try {
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY! },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

function throttleSleepMs(message: string, attempt: number): number {
  const wait = /after (\d+) seconds/.exec(message);
  return wait ? (Number(wait[1]) + 1) * 1_000 : 1_100 * (attempt + 1);
}

async function withOtpBackoff(
  op: () => Promise<{ error: { message: string } | null }>,
  attempts = 8,
): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const { error } = await op();
    if (!error) return;
    const throttled = /only request this after|rate limit|too many requests/i.test(error.message);
    if (!throttled || i === attempts - 1) throw error;
    await new Promise((r) => setTimeout(r, throttleSleepMs(error.message, i)));
  }
}

async function requestOtpWithBackoff(client: SupabaseClient, phone: string, attempts = 8) {
  await withOtpBackoff(() => client.auth.signInWithOtp({ phone }), attempts);
}

// Bucket limits (20260909040000): avatars 5MB image-only, provider_documents
// 10MB image+pdf. Storage enforces Content-Type and size at upload.
describe.skipIf(!reachable)('storage bucket limits (local Supabase)', () => {
  let providerA: SupabaseClient;
  let providerB: SupabaseClient;
  let anon: SupabaseClient;
  let aId: string;
  const created: { bucket: string; path: string }[] = [];

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    providerA = createClient(LOCAL_URL, ANON_KEY!, opts);
    providerB = createClient(LOCAL_URL, ANON_KEY!, opts);
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);

    for (const [client, phone] of [
      [providerA, PROVIDER_A_PHONE],
      [providerB, PROVIDER_B_PHONE],
    ] as const) {
      await requestOtpWithBackoff(client, phone);
      await withOtpBackoff(() => client.auth.verifyOtp({ phone, token: TEST_OTP, type: 'sms' }));
    }
    const { data } = await providerA.auth.getUser();
    aId = data.user!.id;
  });

  afterAll(async () => {
    for (const { bucket, path } of created) {
      await providerA?.storage.from(bucket).remove([path]).catch(() => undefined);
    }
    await providerA?.auth.signOut();
    await providerB?.auth.signOut();
  });

  it('rejects text/html uploads to avatars (MIME allowlist)', async () => {
    // Positive path first: the same owner CAN put a real image in the same
    // folder, so the rejection below is the MIME rule, not RLS or a bad path.
    const okPath = `${aId}/pr3-${RUN}-${Date.now()}-probe.png`;
    const { error: okErr } = await providerA.storage.from('avatars').upload(
      okPath,
      new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }),
      { contentType: 'image/png', upsert: true },
    );
    expect(okErr).toBeNull();
    created.push({ bucket: 'avatars', path: okPath });

    const path = `${aId}/pr3-${RUN}-${Date.now()}-probe.html`;
    const { error } = await providerA.storage.from('avatars').upload(
      path,
      new Blob(['<h1>not an image</h1>'], { type: 'text/html' }),
      { contentType: 'text/html', upsert: true },
    );
    expect(error?.message ?? '').toMatch(/mime/i);
  });

  it('rejects oversize uploads to avatars (>5MB)', async () => {
    const path = `${aId}/pr3-${RUN}-${Date.now()}-probe-big.jpg`;
    const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/jpeg' });
    const { error } = await providerA.storage.from('avatars').upload(path, big, {
      contentType: 'image/jpeg',
      upsert: true,
    });
    expect(error?.message ?? '').toMatch(/size|large|exceed/i);
  });

  it("provider B CANNOT download A's provider_documents file", async () => {
    const path = `${aId}/pr3-${RUN}-${Date.now()}-probe.png`;
    const small = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
      type: 'image/png',
    });
    const { error: upErr } = await providerA.storage.from('provider_documents').upload(path, small, {
      contentType: 'image/png',
      upsert: true,
    });
    expect(upErr).toBeNull();
    created.push({ bucket: 'provider_documents', path });

    const { data: stolen, error } = await providerB.storage.from('provider_documents').download(path);
    expect(stolen).toBeNull();
    expect(error).not.toBeNull();
  });

  it('anon can list the public avatars bucket but sees nothing in provider_documents', async () => {
    const { error: avErr } = await anon.storage.from('avatars').list(aId, { limit: 1 });
    // Public bucket: listable (rows may be empty locally — the point is no 42501).
    expect(avErr).toBeNull();

    const { data, error: docErr } = await anon.storage.from('provider_documents').list(aId, {
      limit: 1,
    });
    // Private bucket, no anon SELECT policy: RLS filters to nothing (or errors).
    // Either way anon must never see A's object.
    expect(docErr ? [] : (data ?? [])).toHaveLength(0);
  });
});

if (!reachable) {
  console.warn(
    '\n[storage.db.test] SKIPPED: local Supabase unreachable at http://127.0.0.1:54321\n' +
      'Start it with `supabase start` then re-run `pnpm test` for storage coverage.\n',
  );
}
