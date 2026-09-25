import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Missing Supabase env');
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const CUSTOMER_EMAIL = 'e2e-customer@test.internal';

// find or create auth user
async function findUserByEmail(email) {
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const u = data.users.find(c => c.email?.toLowerCase() === email.toLowerCase());
    if (u || data.users.length < perPage) return u ?? null;
  }
}

let user = await findUserByEmail(CUSTOMER_EMAIL);
if (!user) {
  const { data, error } = await sb.auth.admin.createUser({
    email: CUSTOMER_EMAIL, password: 'CustomerPass123!', email_confirm: true,
    user_metadata: { full_name: 'Test Customer' },
  });
  if (error) throw error;
  user = data.user;
  console.log('Created customer auth user', user.id);
} else {
  console.log('Found customer auth user', user.id);
}

const { error: profErr } = await sb.from('profiles').upsert({
  id: user.id, email: CUSTOMER_EMAIL, full_name: 'Test Customer', role: 'customer', phone: '+447700900123',
}, { onConflict: 'id' });
if (profErr) throw profErr;
console.log('Upserted profile');

// cleanup old e2e bookings for this customer with same notes marker
await sb.from('chef_bookings').delete().eq('customer_id', user.id).like('notes', 'E2E Test%');

const payload = {
  customer_id: user.id,
  event_type: 'birthday',
  event_date: '2026-10-15',
  time_slot: 'dinner',
  guest_count: 8,
  cuisine: ['North Indian', 'Live Grill'],
  dishes_count: 5,
  venue_type: 'home_kitchen',
  helpers_count: 1,
  address: '10 Downing St, London',
  postcode: 'SW1A 2AA',
  notes: 'E2E Test: Need Chef Rahul, low oil, celebrate birthday',
  status: 'requested',
};
const { data: booking, error: bErr } = await sb.from('chef_bookings').insert(payload).select('id').single();
if (bErr) throw bErr;
console.log('BOOKING_ID=' + booking.id);
fs.writeFileSync('scripts/.e2e-chef-booking.json', JSON.stringify({ bookingId: booking.id, customerId: user.id }, null, 2));
