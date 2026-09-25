import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const PROVIDER_API = 'http://localhost:3001';
const PENDING_PHONE = '447700900002';
const PENDING_ID = 'a0000000-0000-4000-8000-000000000002';
const APPROVED_PHONE = '447700900001';
const APPROVED_ID = 'a0000000-0000-4000-8000-000000000001';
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

  console.log('--- Testing Provider KYC Verification Flow via API ---');

  // Sign in as pending provider to get session cookie/token
  const authRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify({ phone: PENDING_PHONE, token: TEST_OTP, type: 'sms' }),
  });
  const authData = await authRes.json();
  const token = authData.access_token;
  const refreshToken = authData.refresh_token;

  // Next.js Supabase auth cookie format
  // In Supabase SSR client: `sb-${projectRef}-auth-token` or similar
  // Let's create an authenticated Supabase client for pending provider
  const pendingClient = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await pendingClient.auth.setSession({ access_token: token, refresh_token: refreshToken });

  // Clean pending provider docs
  await service.from('provider_documents').delete().eq('provider_id', PENDING_ID);
  await service.from('profiles').update({ kyc_status: 'pending' }).eq('id', PENDING_ID);

  // Setup: upload ID and selfie only
  await service.from('provider_documents').insert([
    { provider_id: PENDING_ID, doc_type: 'id', storage_path: `${PENDING_ID}/id.jpg` },
    { provider_id: PENDING_ID, doc_type: 'selfie', storage_path: `${PENDING_ID}/selfie.jpg` },
  ]);

  // Call /api/kyc/verify with consent: true, using Bearer or cookie
  // Let's see how apps/provider/app/api/kyc/verify/route.ts authenticates:
  // It calls `const db = await getSupabaseServer(); const { data: { user } } = await db.auth.getUser();`
  // getSupabaseServer reads cookies.
  // We can pass the standard sb-127-auth-token cookies or simulate calling submitProviderDocumentsForReview directly,
  // or pass cookies!
  // Let's check how cookies are named in apps/provider!
  const projectRef = '127';
  const cookieVal = JSON.stringify([token, refreshToken, null, null, null]);
  const cookieHeader = `sb-${projectRef}-auth-token=${encodeURIComponent(cookieVal)}; sb-localhost-auth-token=${encodeURIComponent(cookieVal)}`;

  {
    const res = await fetch(`${PROVIDER_API}/api/kyc/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookieHeader,
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ bg_consent: true }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 200 && Array.isArray(body?.missing) && body.missing.includes('dbs') && body.complete === false;
    record('6a. Submit with only ID + selfie -> missing: ["dbs"], complete: false', passed, { status, body });
  }

  // Now add valid DBS
  const today = new Date().toISOString().slice(0, 10);
  await service.from('provider_documents').insert({
    provider_id: PENDING_ID,
    doc_type: 'dbs',
    storage_path: `${PENDING_ID}/dbs.pdf`,
    issued_on: today,
    dbs_level: 'standard',
  });

  {
    const res = await fetch(`${PROVIDER_API}/api/kyc/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookieHeader,
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ bg_consent: true }),
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 200 && Array.isArray(body?.missing) && body.missing.length === 0 && body.complete === true;
    record('6b. Submit with ID + selfie + DBS -> missing: [], complete: true', passed, { status, body });
  }

  // Clean pending provider docs
  await service.from('provider_documents').delete().eq('provider_id', PENDING_ID);
  await service.from('profiles').update({ kyc_status: 'pending' }).eq('id', PENDING_ID);

  console.log(`\n========================================`);
  console.log(`Section 2 API Probes: ${results.every(r => r.passed) ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
  console.log(`Passed: ${results.filter(r => r.passed).length}/${results.length}`);
  console.log(`========================================\n`);
}

main().catch(err => {
  console.error('Fatal Section 2 error:', err);
  process.exit(1);
});
