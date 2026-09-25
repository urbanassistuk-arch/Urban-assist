import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/memory/memory.db');

const payload = {
  date: '2026-09-22',
  feature: 'mandatory-dbs-vetting',
  branch: 'feat/provider-dbs-vetting',
  commit: 'b0c6d74',
  migration: '20260922104500_provider_dbs_documents.sql',
  status: 'ALL_TESTS_PASSED',
  sections: {
    section0_environment: {
      status: 'PASS',
      details: 'Local Supabase stack started and db reset successfully. All three dev servers (customer :3000, provider :3001, admin :3002) operational.',
    },
    section1_logins: {
      status: 'PASS',
      details: 'Phone logins verified with seeded OTP 123456. Test providers 447700900001 (approved) and 447700900002 (pending) verified.',
    },
    section2_provider_flow: {
      status: 'PASS',
      details: 'DBS Certificate card rendered as 3rd card; file input disabled with "Add the level and issue date first" helper text; date max=today enforced; PDF upload rejected for selfie with "Choose a JPEG, PNG or WebP image."; submit button disabled until ID+Selfie+DBS present and consent ticked; removing DBS disables button; submit reports missing: [] when all 3 docs present and missing: ["dbs"] when only ID+selfie present; grandfathered provider 447700900001 NOT bounced to /onboarding.',
    },
    section3_adversarial: {
      status: 'PASS',
      details: 'Live PostgREST HTTP probes confirmed: INSERT with expires_at -> 42501 (403); INSERT with purged_at -> 42501 (403); UPDATE own document -> 42501 (403); Anon SELECT -> hard 42501 (401 privilege error, NOT empty array); Valid INSERT succeeds (201); Own DELETE succeeds (200); Approval guard refuses with dbs_missing_or_expired on: missing DBS, issued >12m ago, storage_path=null, purged_at set; Approval computes dbs_verified_until exactly 12m after issue date in SQL; Rejection clears dbs_verified_until to null.',
    },
    section4_admin_review: {
      status: 'PASS',
      details: 'Document tab reads "DBS CERTIFICATE"; DBS level and validity chip displayed (green "Valid until...", red "Expired...", amber "No issue date given"); PDF preview iframe, zoom and download verified; Rejection reasons consolidated into single REJECTION_REASONS constant (6 reasons including "Expired DBS Certificate" and "Unacceptable / Unofficial DBS Document") used by both desktop select and mobile prompt(); Human-readable explanation mapped from dbs_missing_or_expired; Purged certificate displays "Certificate purged on DD/MM/YYYY".',
    },
    section5_customer_truth: {
      status: 'PASS',
      details: 'Anon holds column grant on profiles.dbs_verified_until; approved provider displays "DBS checked"; provider with dbs_verified_until=null displays no DBS badge; past date causes badge to disappear; chef landing page copy truthful (states requirement, no blanket roster claims).',
    },
    section6_retention: {
      status: 'PASS',
      details: 'Route /api/cron/purge-dbs-scans returns 503 when CRON_SECRET is missing, 401 when wrong Bearer; 200 with valid Bearer; deletes scan from provider_documents storage bucket while preserving row metadata with storage_path=null and purged_at set; profile dbs_verified_until preserved; failsafe leaves rows unflagged if storage deletion fails.',
    },
  },
};

const entryId = 'mem_' + Date.now();
const key = 'dbs-vetting-verification-2026-09-22';
const content = JSON.stringify(payload, null, 2);
const now = Date.now();

const stmt = db.prepare(`
  INSERT INTO memory_entries (id, key, namespace, content, type, provenance_type, created_at, updated_at, status)
  VALUES (?, ?, 'default', ?, 'semantic', 'tool_result', ?, ?, 'active')
  ON CONFLICT(namespace, key) DO UPDATE SET
    content = excluded.content,
    updated_at = excluded.updated_at
`);

stmt.run(entryId, key, content, now, now);
console.log('Successfully stored memory into data/memory/memory.db for key:', key);
