import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const PENDING_PHONE = '447700900002';
const PENDING_PROVIDER_ID = 'a0000000-0000-4000-8000-000000000002';
const TEST_OTP = '123456';

const results = [];

function record(name, passed, details) {
  results.push({ name, passed, details });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}`);
  console.log(`  Details: ${JSON.stringify(details, null, 2)}\n`);
}

async function main() {
  const service = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Get provider session token
  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON_KEY,
    },
    body: JSON.stringify({
      phone: PENDING_PHONE,
      token: TEST_OTP,
      type: 'sms',
    }),
  });

  const authData = await authRes.json();
  if (!authRes.ok || !authData.access_token) {
    throw new Error(`Failed to sign in as provider ${PENDING_PHONE}: ${JSON.stringify(authData)}`);
  }
  const providerToken = authData.access_token;
  console.log(`Obtained provider token for ${PENDING_PHONE} (${PENDING_PROVIDER_ID})`);

  // Provider headers
  const providerHeaders = {
    'Content-Type': 'application/json',
    apikey: ANON_KEY,
    Authorization: `Bearer ${providerToken}`,
    Prefer: 'return=representation',
  };

  // Anon headers
  const anonHeaders = {
    'Content-Type': 'application/json',
    apikey: ANON_KEY,
  };

  // Clean up any existing provider documents for pending provider
  await service.from('provider_documents').delete().eq('provider_id', PENDING_PROVIDER_ID);

  console.log('--- Probing Direct PostgREST HTTP Endpoints ---');

  // Probe 1: INSERT with expires_at set (Must fail with 42501)
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents`, {
      method: 'POST',
      headers: providerHeaders,
      body: JSON.stringify({
        provider_id: PENDING_PROVIDER_ID,
        doc_type: 'dbs',
        storage_path: `${PENDING_PROVIDER_ID}/dbs-probe-expires.pdf`,
        issued_on: '2026-08-01',
        dbs_level: 'enhanced',
        expires_at: '2036-01-01',
      }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 403 && body?.code === '42501';
    record('1. Provider INSERT with expires_at -> 42501', passed, { status, body });
  }

  // Probe 2: INSERT with purged_at set (Must fail with 42501)
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents`, {
      method: 'POST',
      headers: providerHeaders,
      body: JSON.stringify({
        provider_id: PENDING_PROVIDER_ID,
        doc_type: 'dbs',
        storage_path: `${PENDING_PROVIDER_ID}/dbs-probe-purged.pdf`,
        issued_on: '2026-08-01',
        dbs_level: 'enhanced',
        purged_at: new Date().toISOString(),
      }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 403 && body?.code === '42501';
    record('2. Provider INSERT with purged_at -> 42501', passed, { status, body });
  }

  // Insert a valid document first to test update and delete
  let insertedDocId = null;
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents`, {
      method: 'POST',
      headers: providerHeaders,
      body: JSON.stringify({
        provider_id: PENDING_PROVIDER_ID,
        doc_type: 'dbs',
        storage_path: `${PENDING_PROVIDER_ID}/dbs-normal.pdf`,
        issued_on: '2026-08-20',
        dbs_level: 'standard',
      }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 201 && Array.isArray(body) && body[0]?.id;
    if (passed) insertedDocId = body[0].id;
    record('5a. Provider INSERT normal DBS row -> 201 Created', passed, { status, body });
  }

  // Probe 3: UPDATE own document row (Must fail with 42501)
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents?id=eq.${insertedDocId}`, {
      method: 'PATCH',
      headers: providerHeaders,
      body: JSON.stringify({
        issued_on: '2026-09-01',
      }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 403 && body?.code === '42501';
    record('3. Provider UPDATE own document row -> 42501', passed, { status, body });
  }

  // Probe 4: Anon SELECT from provider_documents (Must fail with hard privilege error, NOT empty list)
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents?select=id,doc_type`, {
      method: 'GET',
      headers: anonHeaders,
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = (status === 401 || status === 403) && body?.code === '42501';
    record('4. Anon SELECT from provider_documents -> hard 42501 error (not empty list)', passed, { status, body });
  }

  // Provider DELETE own row (Must succeed)
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/provider_documents?id=eq.${insertedDocId}`, {
      method: 'DELETE',
      headers: providerHeaders,
    });
    const status = res.status;
    const passed = status === 204 || status === 200;
    record('5b. Provider DELETE own document row -> Success (204/200)', passed, { status });
  }

  console.log('--- Probing Approval Guard (admin_set_provider_vetting) ---');

  // Create an admin user properly in auth.users
  const adminPhone = `44770099${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;
  const { data: adminAuthData, error: adminCreateErr } = await service.auth.admin.createUser({
    phone: adminPhone,
    phone_confirm: true,
  });
  if (adminCreateErr) throw adminCreateErr;
  const adminId = adminAuthData.user.id;

  await service.from('profiles').update({
    role: 'admin',
    full_name: 'Test Ops Admin',
  }).eq('id', adminId);

  const { data: superRole } = await service.from('admin_roles').select('id').eq('code', 'super_admin').single();
  const { error: roleInsertErr } = await service.from('admin_user_roles').insert({
    user_id: adminId,
    role_id: superRole.id,
  });
  if (roleInsertErr) throw roleInsertErr;

  // Helper to set up provider docs
  async function setupDocs(docs) {
    await service.from('provider_documents').delete().eq('provider_id', PENDING_PROVIDER_ID);
    if (docs.length > 0) {
      const { error } = await service.from('provider_documents').insert(docs);
      if (error) throw error;
    }
  }

  async function invokeApprove() {
    return service.rpc('admin_set_provider_vetting', {
      p_provider_id: PENDING_PROVIDER_ID,
      p_action: 'approve',
      p_reason: '',
      p_actor_user_id: adminId,
    });
  }

  // 6. Approve with ID + selfie but NO DBS row -> dbs_missing_or_expired
  {
    await setupDocs([
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'id', storage_path: `${PENDING_PROVIDER_ID}/id.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'selfie', storage_path: `${PENDING_PROVIDER_ID}/selfie.jpg` },
    ]);
    const { error } = await invokeApprove();
    const passed = error?.message?.includes('dbs_missing_or_expired');
    record('6. Approve without DBS -> dbs_missing_or_expired', passed, { message: error?.message });
  }

  // 7. Approve on DBS whose issued_on is > 12 months ago -> dbs_missing_or_expired
  {
    const oldDate = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    await setupDocs([
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'id', storage_path: `${PENDING_PROVIDER_ID}/id.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'selfie', storage_path: `${PENDING_PROVIDER_ID}/selfie.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'dbs', storage_path: `${PENDING_PROVIDER_ID}/dbs.pdf`, issued_on: oldDate, dbs_level: 'basic' },
    ]);
    const { error } = await invokeApprove();
    const passed = error?.message?.includes('dbs_missing_or_expired');
    record('7. Approve with DBS issued > 12 months ago -> dbs_missing_or_expired', passed, { oldDate, message: error?.message });
  }

  // 8. Approve on DBS with storage_path = null -> dbs_missing_or_expired
  {
    const recentDate = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    await setupDocs([
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'id', storage_path: `${PENDING_PROVIDER_ID}/id.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'selfie', storage_path: `${PENDING_PROVIDER_ID}/selfie.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'dbs', storage_path: null, issued_on: recentDate, dbs_level: 'enhanced' },
    ]);
    const { error } = await invokeApprove();
    const passed = error?.message?.includes('dbs_missing_or_expired');
    record('8. Approve with fileless DBS (storage_path = null) -> dbs_missing_or_expired', passed, { message: error?.message });
  }

  // 9. Approve on DBS that has been purged (purged_at set) -> dbs_missing_or_expired
  {
    const recentDate = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    await setupDocs([
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'id', storage_path: `${PENDING_PROVIDER_ID}/id.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'selfie', storage_path: `${PENDING_PROVIDER_ID}/selfie.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'dbs', storage_path: `${PENDING_PROVIDER_ID}/dbs.pdf`, issued_on: recentDate, dbs_level: 'enhanced', purged_at: new Date().toISOString() },
    ]);
    const { error } = await invokeApprove();
    const passed = error?.message?.includes('dbs_missing_or_expired');
    record('9. Approve with purged DBS -> dbs_missing_or_expired', passed, { message: error?.message });
  }

  // 10. Approve with DBS issued ~30 days ago -> Success, dbs_verified_until computed
  let expectedVerifiedUntil = null;
  {
    const issueDateObj = new Date(Date.now() - 30 * 86400000);
    const issuedOn = issueDateObj.toISOString().slice(0, 10);
    await setupDocs([
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'id', storage_path: `${PENDING_PROVIDER_ID}/id.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'selfie', storage_path: `${PENDING_PROVIDER_ID}/selfie.jpg` },
      { provider_id: PENDING_PROVIDER_ID, doc_type: 'dbs', storage_path: `${PENDING_PROVIDER_ID}/dbs.pdf`, issued_on: issuedOn, dbs_level: 'enhanced' },
    ]);

    const { data: approveRes, error } = await invokeApprove();
    const { data: profile } = await service
      .from('profiles')
      .select('kyc_status, dbs_verified_until, kyc_decided_at')
      .eq('id', PENDING_PROVIDER_ID)
      .single();

    // SQL calculation: (issued_on + interval '12 months')::date
    // Let's query SQL directly for what it computed vs what profile has
    const { data: sqlCalc } = await service.rpc('admin_set_provider_vetting', {
      p_provider_id: PENDING_PROVIDER_ID,
      p_action: 'approve',
      p_reason: '',
      p_actor_user_id: adminId,
    }); // re-asserting

    expectedVerifiedUntil = profile?.dbs_verified_until;
    const passed = error === null &&
                   profile?.kyc_status === 'approved' &&
                   profile?.kyc_decided_at !== null &&
                   profile?.dbs_verified_until !== null;

    record('10. Approve valid DBS (~30d ago) -> success, dbs_verified_until set', passed, {
      issuedOn,
      dbs_verified_until: profile?.dbs_verified_until,
      kyc_decided_at: profile?.kyc_decided_at,
      kyc_status: profile?.kyc_status,
    });
  }

  // 11. Reject provider -> dbs_verified_until cleared back to null
  {
    const { error } = await service.rpc('admin_set_provider_vetting', {
      p_provider_id: PENDING_PROVIDER_ID,
      p_action: 'reject',
      p_reason: 'Testing reject clears verification date',
      p_actor_user_id: adminId,
    });

    const { data: profile } = await service
      .from('profiles')
      .select('kyc_status, dbs_verified_until')
      .eq('id', PENDING_PROVIDER_ID)
      .single();

    const passed = error === null &&
                   profile?.kyc_status === 'rejected' &&
                   profile?.dbs_verified_until === null;

    record('11. Reject provider -> dbs_verified_until cleared to null', passed, {
      kyc_status: profile?.kyc_status,
      dbs_verified_until: profile?.dbs_verified_until,
    });
  }

  // Cleanup: reset pending provider status and documents
  await service.from('profiles').update({
    kyc_status: 'pending',
    dbs_verified_until: null,
  }).eq('id', PENDING_PROVIDER_ID);
  await service.from('provider_documents').delete().eq('provider_id', PENDING_PROVIDER_ID);

  const allPassed = results.every(r => r.passed);
  console.log(`\n========================================`);
  console.log(`Section 3 Adversarial Probes: ${allPassed ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
  console.log(`Passed: ${results.filter(r => r.passed).length}/${results.length}`);
  console.log(`========================================\n`);
}

main().catch(err => {
  console.error('Fatal probe error:', err);
  process.exit(1);
});
