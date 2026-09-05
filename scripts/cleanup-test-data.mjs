// One-off cleanup of seed/test data on the LIVE project (PR6 E1).
// Service role from apps/admin/.env, same env/REST pattern as
// scripts/seed-service-skus.mjs. Scope is explicit, never pattern-wide.
//
//   node scripts/cleanup-test-data.mjs --check   # dry run, prints everything
//   node scripts/cleanup-test-data.mjs --apply   # performs the writes
//   node scripts/cleanup-test-data.mjs --reviews-only [--apply]
//     # reviews leg only (owner-approved 2026-09-05: bookings stay live, so
//     # the bookings assertions would abort before reviews are reached).
//
// Without --apply nothing is written.
//
// What it touches:
//   - bookings with short_code in ['53998553','CA381BE5'] AND customer_id =
//     the 447700900003 test customer. --check ASSERTS status in
//     ('pending_match','unmatched'),
//     payment_method='cash', provider_id IS NULL, wallet_applied_pence=0 and
//     no payments row — otherwise it aborts with the reason. --apply then
//     updates the booking row (cancelled/cancelled_at/cancellation_reason)
//     and deletes its booking_offers rows. Nothing touches wallet, Stripe or
//     notifications because the assertions proved there is nothing to touch.
//   - reviews authored by the seed "Test User" customers (author_id in the 8
//     seed ids) PLUS — owner-approved 2026-09-05 — reviews by the 3 live test
//     accounts in TEST_ACCOUNT_IDS. Each leg first confirms its ids EXIST in
//     the live DB and stops (never falls back to name matching) otherwise.
//
// DEVIATION from the execution brief (verified 2026-09-05): the brief's third
// write — a booking_status_history SQL insert — is impossible. No such table
// exists in supabase/migrations, supabase/seed.sql, or the live project
// (GET /rest/v1/booking_status_history -> 404). The real cancel path records
// history in Firestore (bookings/{id}/status_stream via appendBookingStatus,
// packages/integrations/src/firebase/status-admin.ts), which this REST-only
// script cannot reach. The cancellation itself is fully recorded on the
// bookings row (status/cancelled_at/cancellation_reason).
//
// Homepage caches 300s — cleaned data appears on the home rail after that.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const APPLY = process.argv.includes('--apply');
const REVIEWS_ONLY = process.argv.includes('--reviews-only');

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = readFileSync(`${ROOT}/apps/admin/.env`, 'utf8');
const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
const URL_BASE = get('NEXT_PUBLIC_SUPABASE_URL');
const KEY = get('SUPABASE_SERVICE_ROLE_KEY');
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

const BOOKING_CODES = ['53998553', 'CA381BE5'];
const TEST_PHONE = '+447700900003';
const SEED_CUSTOMER_IDS = [
  'a0000000-0000-4000-8000-000000000003',
  'a0000000-0000-4000-8000-000000000004',
  'a0000000-0000-4000-8000-000000000005',
  'a0000000-0000-4000-8000-000000000006',
  'a0000000-0000-4000-8000-000000000007',
  'a0000000-0000-4000-8000-000000000008',
  'a0000000-0000-4000-8000-000000000009',
  'a0000000-0000-4000-8000-00000000000a',
];

// Owner-approved 2026-09-05 (round-2 review): the 8 seed ids match ZERO live
// rows; the 4 live test-account reviews are authored by these 3 test accounts
// (verified read-only 2026-09-05: +447700900003 "Seple" x2, 447123456789
// "Aniket Karmakar" x1, +919876543210 "Test User" x1 — the "Test U." on the
// homepage). Exact ids only: --check aborts unless ALL THREE exist live
// (never name-matching).
const TEST_ACCOUNT_IDS = [
  '2fb6b874-e74b-48c3-9bd2-b8e6f9c6a259',
  '4678e11b-4409-45ff-afb1-37402b014147',
  '8d7cd437-6934-4233-a9b1-c3a7ce764de7',
];

async function rest(path, opts = {}) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: H, ...opts });
  if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`);
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

function abort(reason) {
  console.error(`\nABORT: ${reason}\n`);
  process.exit(1);
}

console.log(APPLY ? 'mode: --apply (WRITES)' : 'mode: --check (dry run, nothing written)');
if (REVIEWS_ONLY) console.log('scope: --reviews-only (bookings leg skipped entirely)');

// 1. Resolve the test customer — never fall back to anything else.
const customers = await rest(`profiles?select=id,phone&phone=eq.${encodeURIComponent(TEST_PHONE)}`);
if (!customers.length) abort(`test customer ${TEST_PHONE} not found in the live DB`);
const customerId = customers[0].id;
console.log(`test customer: ${TEST_PHONE} -> ${customerId}`);

// 2. Bookings in scope (skipped entirely under --reviews-only: the bookings
//    stay live per the owner decision, so their assertions are not evaluated).
let bookings = [];
if (!REVIEWS_ONLY) {
  bookings = await rest(
    `bookings?select=id,short_code,status,payment_method,provider_id,wallet_applied_pence,cancelled_at&short_code=in.(${BOOKING_CODES.join(',')})&customer_id=eq.${customerId}`,
  );
  console.log(`\nbookings in scope: ${bookings.length} (want ${BOOKING_CODES.length})`);
  for (const b of bookings) {
    console.log(`  - ${b.short_code} id=${b.id} status=${b.status} pay=${b.payment_method} provider=${b.provider_id} wallet=${b.wallet_applied_pence} cancelled_at=${b.cancelled_at}`);
  }
  const foundCodes = new Set(bookings.map((b) => b.short_code));
  for (const c of BOOKING_CODES) {
    if (!foundCodes.has(c)) abort(`booking #${c} not found for the test customer — refusing to continue`);
  }
  // 3. Safety assertions (the safe subset depends on ALL of these holding).
  // 'unmatched' is accepted alongside 'pending_match': the matcher moves test
  // bookings out of pending_match with no provider attached.
  for (const b of bookings) {
    if (b.status !== 'pending_match' && b.status !== 'unmatched') abort(`booking #${b.short_code} status is '${b.status}', not 'pending_match'/'unmatched'`);
    if (b.payment_method !== 'cash') abort(`booking #${b.short_code} payment_method is '${b.payment_method}', not 'cash'`);
    if (b.provider_id !== null) abort(`booking #${b.short_code} already has provider ${b.provider_id}`);
    if ((b.wallet_applied_pence ?? 0) !== 0) abort(`booking #${b.short_code} has wallet_applied_pence=${b.wallet_applied_pence}`);
    const pay = await rest(`payments?select=id&booking_id=eq.${b.id}`);
    if (pay.length) abort(`booking #${b.short_code} has ${pay.length} payments row(s)`);
  }
  console.log('safety assertions hold: pending_match/unmatched + cash + no provider + no wallet + no payments.');
} else {
  console.log('\nbookings leg skipped (--reviews-only).');
}

// 4. Seed-authored reviews (plan scope; matches 0 live rows as of 2026-09-05)
//    + test-account reviews (owner-approved scope, TEST_ACCOUNT_IDS).
const liveSeeds = await rest(`profiles?select=id&id=in.(${SEED_CUSTOMER_IDS.join(',')})`);
const liveSeedIds = new Set(liveSeeds.map((p) => p.id));
console.log(`\nseed customer ids present live: ${liveSeedIds.size}/8`);
const liveTests = await rest(`profiles?select=id,phone&id=in.(${TEST_ACCOUNT_IDS.join(',')})`);
const liveTestIds = new Set(liveTests.map((p) => p.id));
for (const id of TEST_ACCOUNT_IDS) {
  if (!liveTestIds.has(id)) abort(`test account ${id} not found in the live DB — stopping (never name-matching)`);
}
console.log(`test account ids present live: ${liveTestIds.size}/${TEST_ACCOUNT_IDS.length}`);
const authorIds = [...liveSeedIds, ...liveTestIds];
const reviews = authorIds.length
  ? await rest(
      `reviews?select=id,author_id,rating,comment,created_at&author_id=in.(${authorIds.join(',')})&order=created_at`,
    )
  : [];
console.log(`reviews in scope (seed + test accounts): ${reviews.length}`);
for (const r of reviews.slice(0, 30)) {
  console.log(`  - ${r.id} author=${r.author_id} rating=${r.rating} ${(r.comment ?? '').slice(0, 80)}`);
}
if (reviews.length > 30) console.log(`  … +${reviews.length - 30} more`);

if (!APPLY) {
  console.log('\n--check done. Re-run with --apply to perform the writes above.\n');
  process.exit(0);
}

// 5. Apply.
if (!REVIEWS_ONLY) {
  for (const b of bookings) {
    await rest(`bookings?id=eq.${b.id}`, {
      method: 'PATCH',
      headers: { ...H, Prefer: 'return=representation' },
      body: JSON.stringify({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancellation_reason: 'test data',
      }),
    });
    await rest(`booking_offers?booking_id=eq.${b.id}`, { method: 'DELETE' });
    console.log(`cancelled booking #${b.short_code} (${b.id}), deleted its booking_offers`);
  }
}
for (const r of reviews) {
  await rest(`reviews?id=eq.${r.id}`, { method: 'DELETE' });
}
console.log(`deleted ${reviews.length} seed/test-account review(s)`);
console.log('\n--apply done. Homepage caches 300s.\n');
