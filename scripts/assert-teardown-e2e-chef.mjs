import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const ts = () => new Date().toISOString();
const results = [];
const gate = (name, passed, details = '') => {
  results.push({ name, passed });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${ts()} ${name}${details ? ' — ' + details : ''}`);
};

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { bookingId, customerId } = JSON.parse(fs.readFileSync('scripts/.e2e-chef-booking.json', 'utf8'));
console.log(`Asserting booking ${bookingId}`);

const { data: r, error } = await sb.from('chef_bookings').select('*').eq('id', bookingId).single();
gate('row exists', !error && !!r, error?.message || r?.id);
if (r) {
  gate("status === 'cancelled'", r.status === 'cancelled', String(r.status));
  gate('quoted_price_pence === 45000', r.quoted_price_pence === 45000, String(r.quoted_price_pence));
  gate('chef_payout_pence === 32000', r.chef_payout_pence === 32000, String(r.chef_payout_pence));
  gate("assigned_chef === 'Chef Rahul (Pro #12)'", r.assigned_chef === 'Chef Rahul (Pro #12)', String(r.assigned_chef));
  gate('quote_summary contains "Chef + 1 helper"', (r.quote_summary || '').includes('Chef + 1 helper'), (r.quote_summary || '').slice(0, 80));
  gate('admin_notes contains "Spoke with customer"', (r.admin_notes || '').includes('Spoke with customer'), (r.admin_notes || '').slice(0, 80));
}

// Teardown: delete seeded booking + customer auth user + profile
const { error: delErr } = await sb.from('chef_bookings').delete().eq('id', bookingId);
gate('teardown: booking deleted', !delErr, delErr?.message || bookingId);
const { error: profDelErr } = await sb.from('profiles').delete().eq('id', customerId);
gate('teardown: customer profile deleted', !profDelErr, profDelErr?.message || customerId);
const { error: userDelErr } = await sb.auth.admin.deleteUser(customerId);
gate('teardown: customer auth user deleted', !userDelErr, userDelErr?.message || customerId);
try { fs.rmSync('scripts/.e2e-chef-booking.json'); } catch {}
try { fs.rmSync('scripts/.e2e-failure.png'); } catch {}

const failed = results.filter((x) => !x.passed);
console.log(`\nDB ASSERT SUMMARY ${ts()}: ${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
