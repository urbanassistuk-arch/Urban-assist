import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const ADMIN_API = 'http://localhost:3002/api/cron/purge-dbs-scans';
const CRON_SECRET = 'test-cron-secret';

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

  console.log('--- Probing Admin Retention Cron Endpoint ---');

  // 1. Missing Authorization header -> 401
  {
    const res = await fetch(ADMIN_API, { method: 'GET' });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 401 && body?.error === 'unauthorized';
    record('1. Missing Authorization header -> 401 unauthorized', passed, { status, body });
  }

  // 2. Wrong bearer token -> 401
  {
    const res = await fetch(ADMIN_API, {
      method: 'GET',
      headers: { Authorization: 'Bearer wrong-secret-token' },
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 401 && body?.error === 'unauthorized';
    record('2. Wrong Bearer token -> 401 unauthorized', passed, { status, body });
  }

  // 3. Valid bearer token with an eligible old DBS scan
  // Setup: create a test provider with kyc_decided_at 40 days ago
  const purgePhone = '447700998877';
  let purgeUserId;
  const { data: existingUser } = await service.auth.admin.listUsers();
  const found = existingUser?.users?.find(u => u.phone === purgePhone);
  if (found) {
    purgeUserId = found.id;
  } else {
    const { data: newUser, error } = await service.auth.admin.createUser({
      phone: purgePhone,
      phone_confirm: true,
    });
    if (error) throw error;
    purgeUserId = newUser.user.id;
  }

  const fortyDaysAgo = new Date(Date.now() - 40 * 86400000).toISOString();
  await service.from('profiles').update({
    role: 'provider',
    kyc_status: 'approved',
    kyc_decided_at: fortyDaysAgo,
    dbs_verified_until: new Date(Date.now() + 325 * 86400000).toISOString().slice(0, 10),
  }).eq('id', purgeUserId);

  // Upload a mock file into provider_documents bucket
  const mockFilePath = `${purgeUserId}/dbs-test-purge.pdf`;
  const fileContent = Buffer.from('Mock DBS Certificate content for retention test');
  await service.storage.from('provider_documents').upload(mockFilePath, fileContent, {
    contentType: 'application/pdf',
    upsert: true,
  });

  // Insert row into provider_documents
  await service.from('provider_documents').delete().eq('provider_id', purgeUserId);
  const { data: insertedDoc, error: docErr } = await service.from('provider_documents').insert({
    provider_id: purgeUserId,
    doc_type: 'dbs',
    storage_path: mockFilePath,
    issued_on: fortyDaysAgo.slice(0, 10),
    dbs_level: 'enhanced',
  }).select().single();
  if (docErr) throw docErr;

  console.log(`Created test provider ${purgeUserId} with doc ${insertedDoc.id} at ${mockFilePath}`);

  // Call purge cron with correct secret
  {
    const res = await fetch(ADMIN_API, {
      method: 'GET',
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    });
    const status = res.status;
    const body = await res.json().catch(() => null);
    const passed = status === 200 && body?.ok === true && body?.purged >= 1;
    record('3. Correct Bearer token -> 200, purged >= 1', passed, { status, body });

    // Verify storage file is gone
    const { data: downloadData, error: downloadErr } = await service.storage.from('provider_documents').download(mockFilePath);
    const fileGone = downloadErr !== null || !downloadData;
    record('3b. Storage file removed from provider_documents bucket', fileGone, { error: downloadErr?.message });

    // Verify provider_documents row keeps metadata, storage_path is null, purged_at is set
    const { data: updatedDoc } = await service.from('provider_documents').select('*').eq('id', insertedDoc.id).single();
    const rowRetained = updatedDoc &&
                        updatedDoc.storage_path === null &&
                        updatedDoc.purged_at !== null &&
                        updatedDoc.issued_on === fortyDaysAgo.slice(0, 10) &&
                        updatedDoc.dbs_level === 'enhanced';
    record('3c. Document row preserved with storage_path=null and purged_at set', rowRetained, { updatedDoc });

    // Verify profile dbs_verified_until is untouched
    const { data: profile } = await service.from('profiles').select('dbs_verified_until, kyc_status').eq('id', purgeUserId).single();
    record('3d. Profile dbs_verified_until survives purge', profile?.dbs_verified_until !== null, { profile });
  }

  // Cleanup test user
  await service.from('provider_documents').delete().eq('provider_id', purgeUserId);
  await service.auth.admin.deleteUser(purgeUserId);

  const allPassed = results.every(r => r.passed);
  console.log(`\n========================================`);
  console.log(`Section 6 Retention: ${allPassed ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
  console.log(`Passed: ${results.filter(r => r.passed).length}/${results.length}`);
  console.log(`========================================\n`);
}

main().catch(err => {
  console.error('Fatal retention error:', err);
  process.exit(1);
});
