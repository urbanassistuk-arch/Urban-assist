import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const CUSTOMER_URL = 'http://localhost:3000';
const PROVIDER_1 = 'a0000000-0000-4000-8000-000000000001';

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

  console.log('--- Section 5: Customer-Facing Truth & Badge Tests ---');

  // 1. Anon column grant check: Anon reads profiles.dbs_verified_until
  {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${PROVIDER_1}&select=id,role,full_name,avatar_url,rating_avg,rating_count,kyc_status,acceptance_rate,dbs_verified_until`, {
      headers: {
        apikey: ANON_KEY,
        'Content-Type': 'application/json',
      },
    });
    const status = res.status;
    const data = await res.json();
    const passed = status === 200 && Array.isArray(data) && data.length === 1 && 'dbs_verified_until' in data[0] && data[0].dbs_verified_until !== null;
    record('1. Anon holds column grant on profiles.dbs_verified_until', passed, { status, data });
  }

  // 2. Rendered provider profile with valid future dbs_verified_until -> shows "DBS checked"
  {
    await service.from('profiles').update({
      dbs_verified_until: '2027-08-23',
      kyc_status: 'approved',
    }).eq('id', PROVIDER_1);

    const res = await fetch(`${CUSTOMER_URL}/providers/${PROVIDER_1}`, {
      headers: { 'Cache-Control': 'no-cache' },
    });
    const html = await res.text();
    const hasDbsChecked = html.includes('DBS checked');
    record('2. Approved provider with valid DBS shows "DBS checked"', hasDbsChecked, {
      status: res.status,
      hasDbsChecked,
    });
  }

  // 3. Provider with dbs_verified_until = null -> NO "DBS checked"
  {
    await service.from('profiles').update({
      dbs_verified_until: null,
    }).eq('id', PROVIDER_1);

    const res = await fetch(`${CUSTOMER_URL}/providers/${PROVIDER_1}`, {
      headers: { 'Cache-Control': 'no-cache' },
    });
    const html = await res.text();
    const hasDbsChecked = html.includes('DBS checked');
    record('3. Provider with dbs_verified_until=null does NOT show "DBS checked"', !hasDbsChecked, {
      status: res.status,
      hasDbsChecked,
    });
  }

  // 4. Provider with past dbs_verified_until -> badge disappears
  {
    await service.from('profiles').update({
      dbs_verified_until: '2024-01-01',
    }).eq('id', PROVIDER_1);

    const res = await fetch(`${CUSTOMER_URL}/providers/${PROVIDER_1}`, {
      headers: { 'Cache-Control': 'no-cache' },
    });
    const html = await res.text();
    const hasDbsChecked = html.includes('DBS checked');
    record('4. Provider with expired dbs_verified_until does NOT show "DBS checked"', !hasDbsChecked, {
      status: res.status,
      hasDbsChecked,
    });
  }

  // Restore Provider 1 state
  await service.from('profiles').update({
    dbs_verified_until: '2027-08-23',
    kyc_status: 'approved',
  }).eq('id', PROVIDER_1);

  // 5. Scrape Chef on Demand page and analyze copy truth
  {
    const res = await fetch(`${CUSTOMER_URL}/services/chef-on-demand`);
    const html = await res.text();

    // Check trust strip text
    const hasBlanketClaim = /Every chef is DBS checked|All chefs have DBS|100% DBS checked/i.test(html);
    const hasRequirementText = html.includes('We require a current DBS certificate from any chef working around children or vulnerable guests, verified before we approve them.');
    const hasFaqRequirementText = html.includes('We also require a DBS certificate, verified by our team before a chef is approved');

    const trustStripClean = !hasBlanketClaim;
    const requirementAccurate = hasRequirementText && hasFaqRequirementText;

    record('5. Chef on Demand landing page copy states requirement rather than blanket claim', trustStripClean && requirementAccurate, {
      hasBlanketClaim,
      hasRequirementText,
      hasFaqRequirementText,
    });
  }

  console.log(`\n========================================`);
  console.log(`Section 5 Customer Truth: ${results.every(r => r.passed) ? 'ALL PASSED' : 'FAILURES DETECTED'}`);
  console.log(`Passed: ${results.filter(r => r.passed).length}/${results.length}`);
  console.log(`========================================\n`);
}

main().catch(err => {
  console.error('Fatal Section 5 error:', err);
  process.exit(1);
});
