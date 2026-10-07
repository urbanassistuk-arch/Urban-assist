import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl } from '../../../test-support/local-supabase';
import { dbsValidUntil } from '../../domain/src/providers/services/kyc-service';

/**
 * The DBS pipeline rests on one claim: a provider cannot author their own proof.
 *
 * provider_documents is owner-writable by RLS, so before 20260922104500 a provider
 * could PATCH their own row and set expires_at to any date they liked. Every guard
 * downstream — the approval RPC, the admin's "Valid until" chip, the customer badge —
 * would then be repeating the provider's own claim back as verification.
 *
 * Column grants are the only lever for this (RLS filters rows, never columns), and a
 * grant is exactly the kind of thing that silently disappears when someone re-runs a
 * blanket `grant ... to authenticated`. That is what this file watches.
 */
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

const PROVIDER_APPROVED = 'a0000000-0000-4000-8000-000000000001';
const PROVIDER_PHONE = '447700900001';
const TEST_OTP = '123456';

// Its own throwaway provider and admin rather than a seeded id: this suite drives
// vetting decisions, and the seeded providers are read by rls.db.test.ts running in
// parallel. Local stack only.
//
// Unique per run. Fixed numbers made the fixture collide with itself: createUser
// raises "Phone number already registered by another user", so a run that died
// before afterAll (killed worker, crash, Ctrl-C) poisoned every later run until a
// full db reset — and it failed in beforeAll, where it reads like a broken grant
// rather than leftover state. These users are never signed in as (the RPC is called
// with service_role), so they need no test_otp entry in config.toml.
const RUN = Math.floor(Math.random() * 1e6).toString().padStart(6, '0');
const ADMIN_PHONE = `44770091${RUN}`;
const SUBJECT_PHONE = `44770092${RUN}`;

function future(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
function past(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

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

function throttleSleepMs(message: string, attempt: number): number {
  const wait = /after (\d+) seconds/.exec(message);
  return wait ? (Number(wait[1]) + 1) * 1_000 : 1_100 * (attempt + 1);
}

async function requestOtpWithBackoff(
  client: SupabaseClient,
  phone: string,
  attempts = 8,
): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    const { error } = await client.auth.signInWithOtp({ phone });
    if (!error) return;
    const throttled = /only request this after|rate limit|too many requests/i.test(error.message);
    if (!throttled || i === attempts - 1) throw error;
    await new Promise((r) => setTimeout(r, throttleSleepMs(error.message, i)));
  }
}

describe.skipIf(!reachable)('provider_documents DBS grants and approval guard', () => {
  let authed: SupabaseClient;
  let service: SupabaseClient;
  let adminId: string;
  let subjectId: string;

  async function createUser(phone: string): Promise<string> {
    const { data, error } = await service.auth.admin.createUser({
      phone,
      phone_confirm: true,
    });
    if (error) throw error;
    return data.user!.id;
  }

  beforeAll(async () => {
    service = createClient(LOCAL_URL, SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    authed = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    await requestOtpWithBackoff(authed, PROVIDER_PHONE);
    const { error: verifyErr } = await authed.auth.verifyOtp({
      phone: PROVIDER_PHONE,
      token: TEST_OTP,
      type: 'sms',
    });
    if (verifyErr) throw verifyErr;

    adminId = await createUser(ADMIN_PHONE);
    subjectId = await createUser(SUBJECT_PHONE);

    const { data: role, error: roleErr } = await service
      .from('admin_roles')
      .select('id')
      .eq('code', 'super_admin')
      .single();
    if (roleErr) throw roleErr;
    const { error: grantErr } = await service
      .from('admin_user_roles')
      .insert({ user_id: adminId, role_id: role.id });
    if (grantErr) throw grantErr;

    const { error: profileErr } = await service
      .from('profiles')
      .update({ role: 'provider', kyc_status: 'pending', registration_completed: true })
      .eq('id', subjectId);
    if (profileErr) throw profileErr;
  });

  afterAll(async () => {
    await authed?.auth.signOut();
    if (adminId) await service.auth.admin.deleteUser(adminId);
    if (subjectId) await service.auth.admin.deleteUser(subjectId);
  });

  afterEach(async () => {
    await service.from('provider_documents').delete().eq('provider_id', subjectId);
    // Grant tests write against the seeded provider, whose rows rls.db.test.ts reads
    // in parallel. Cleanup by path prefix, not by doc_type: the seed's own DBS fixture
    // lives at seeds/provider-1-dbs.pdf and must survive.
    await service
      .from('provider_documents')
      .delete()
      .eq('provider_id', PROVIDER_APPROVED)
      .like('storage_path', `${PROVIDER_APPROVED}/dbs-%`);
  });

  /** Give the subject a full, current document set unless told otherwise. */
  async function giveDocuments(dbs: Record<string, unknown> | null) {
    const rows: Record<string, unknown>[] = [
      { provider_id: subjectId, doc_type: 'id', storage_path: `${subjectId}/id.jpg` },
      { provider_id: subjectId, doc_type: 'selfie', storage_path: `${subjectId}/selfie.jpg` },
    ];
    if (dbs) rows.push({ provider_id: subjectId, doc_type: 'dbs', ...dbs });
    const { error } = await service.from('provider_documents').insert(rows);
    if (error) throw error;
  }

  function approve() {
    return service.rpc('admin_set_provider_vetting', {
      p_provider_id: subjectId,
      p_action: 'approve',
      p_reason: '',
      p_actor_user_id: adminId,
    });
  }

  // ── Grants: the provider cannot author their own validity ────────────────

  it('provider CAN insert a DBS document with the level and issue date', async () => {
    // afterEach removes it; deleting here too would mask a revoked DELETE grant.
    const { error } = await authed.from('provider_documents').insert({
      provider_id: PROVIDER_APPROVED,
      doc_type: 'dbs',
      storage_path: `${PROVIDER_APPROVED}/dbs-grant-test.pdf`,
      issued_on: past(10),
      dbs_level: 'basic',
    });

    expect(error).toBeNull();
  });

  it('provider CANNOT insert expires_at — that would be self-certifying validity', async () => {
    const { error } = await authed.from('provider_documents').insert({
      provider_id: PROVIDER_APPROVED,
      doc_type: 'dbs',
      storage_path: `${PROVIDER_APPROVED}/dbs-forged.pdf`,
      issued_on: past(10),
      dbs_level: 'enhanced',
      expires_at: future(3650),
    });

    expect(error).not.toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('provider CANNOT insert purged_at — that would fake a completed retention purge', async () => {
    const { error } = await authed.from('provider_documents').insert({
      provider_id: PROVIDER_APPROVED,
      doc_type: 'dbs',
      storage_path: `${PROVIDER_APPROVED}/dbs-forged-2.pdf`,
      purged_at: new Date().toISOString(),
    });

    expect(error).not.toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('provider CANNOT update their own document rows at all', async () => {
    // UPDATE is revoked outright; replacing a document is delete + insert.
    const { error } = await authed
      .from('provider_documents')
      .update({ issued_on: past(1) })
      .eq('provider_id', PROVIDER_APPROVED);

    expect(error).not.toBeNull();
    expect(error?.code).toBe('42501');
  });

  it('anon cannot read provider_documents at all', async () => {
    const anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon
      .from('provider_documents')
      .select('id, doc_type')
      .eq('provider_id', PROVIDER_APPROVED);

    // Assert the refusal, not merely an empty result. "Zero rows" also happens when
    // a query matches nothing for unrelated reasons, so a future blanket
    // `grant ... to anon` would slip past an emptiness check unnoticed. anon holds
    // no grant on this table at all, so this must be a hard privilege error.
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('anon CAN read profiles.dbs_verified_until, which is what the badge renders', async () => {
    // A missing column grant here returns empty and reads as "not DBS checked",
    // so the badge would silently never appear.
    const anon = createClient(LOCAL_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon
      .from('profiles')
      .select('id, dbs_verified_until')
      .eq('id', PROVIDER_APPROVED)
      .single();

    expect(error).toBeNull();
    expect(data).toHaveProperty('dbs_verified_until');
  });

  // ── The approval guard ───────────────────────────────────────────────────

  it('refuses to approve a provider with no DBS on file', async () => {
    await giveDocuments(null);

    const { error } = await approve();

    expect(error?.message).toContain('dbs_missing_or_expired');
  });

  it('refuses to approve on a DBS issued more than twelve months ago', async () => {
    await giveDocuments({ storage_path: `${subjectId}/dbs.pdf`, issued_on: past(400) });

    const { error } = await approve();

    expect(error?.message).toContain('dbs_missing_or_expired');
  });

  it('refuses to approve on a DBS row with no file attached', async () => {
    // storage_path is nullable for the retention cron and insertable by the
    // provider, so a fileless row is the cheapest way to fake a DBS.
    await giveDocuments({ storage_path: null, issued_on: past(10), dbs_level: 'enhanced' });

    const { error } = await approve();

    expect(error?.message).toContain('dbs_missing_or_expired');
  });

  it('refuses to approve on a DBS whose scan has already been purged', async () => {
    await giveDocuments({
      storage_path: null,
      issued_on: past(10),
      purged_at: new Date().toISOString(),
    });

    const { error } = await approve();

    expect(error?.message).toContain('dbs_missing_or_expired');
  });

  it('approves on a current DBS and writes the validity window itself', async () => {
    const issuedOn = past(30);
    await giveDocuments({ storage_path: `${subjectId}/dbs.pdf`, issued_on: issuedOn, dbs_level: 'enhanced' });

    const { data, error } = await approve();

    expect(error).toBeNull();
    expect(data).toBe('approved');

    const { data: profile } = await service
      .from('profiles')
      .select('kyc_status, dbs_verified_until, kyc_decided_at')
      .eq('id', subjectId)
      .single();

    expect(profile?.kyc_status).toBe('approved');
    expect(profile?.kyc_decided_at).not.toBeNull();
    // Pinned against the domain helper, not a third hand-rolled date calculation.
    // SQL's `+ interval '12 months'` clamps month-end (2026-01-31 → 2027-01-31) where
    // a naive JS setUTCMonth rolls over into March; asserting against dbsValidUntil is
    // the contract we actually want held — the SQL gate and the TS completeness check
    // agreeing on the same day.
    expect(profile?.dbs_verified_until).toBe(dbsValidUntil(issuedOn));
  });

  it('clears the validity window on rejection', async () => {
    await giveDocuments({ storage_path: `${subjectId}/dbs.pdf`, issued_on: past(30) });
    await approve();

    const { error } = await service.rpc('admin_set_provider_vetting', {
      p_provider_id: subjectId,
      p_action: 'reject',
      p_reason: 'Certificate illegible',
      p_actor_user_id: adminId,
    });
    expect(error).toBeNull();

    const { data: profile } = await service
      .from('profiles')
      .select('kyc_status, dbs_verified_until')
      .eq('id', subjectId)
      .single();

    expect(profile?.kyc_status).toBe('rejected');
    expect(profile?.dbs_verified_until).toBeNull();
  });
});
