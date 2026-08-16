import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Error: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY environment variables are required.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL || 'urbanassistuk@gmail.com';
  const password = process.env.ADMIN_PASSWORD;

  if (!password) {
    console.error('Error: ADMIN_PASSWORD environment variable is required.');
    process.exit(1);
  }

  console.log(`Checking if user ${email} exists...`);
  
  const { data: usersData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) {
    console.error('List users error:', listErr);
    return;
  }

  let user = usersData.users.find((u) => u.email === email);

  if (user) {
    console.log(`User found (${user.id}). Updating password & confirming email...`);
    const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      user_metadata: { role: 'admin', full_name: 'Urban Assist Admin' },
    });
    if (updateErr) {
      console.error('Update user error:', updateErr);
      return;
    }
    user = updated.user;
  } else {
    console.log(`User not found. Creating user ${email}...`);
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { role: 'admin', full_name: 'Urban Assist Admin' },
    });
    if (createErr) {
      console.error('Create user error:', createErr);
      return;
    }
    user = created.user;
  }

  console.log(`User ID: ${user.id}`);

  const { error: profileErr } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      email: email,
      full_name: 'Urban Assist Admin',
      role: 'admin',
      updated_at: new Date().toISOString(),
    });

  if (profileErr) {
    console.error('Profile upsert error:', profileErr);
  } else {
    console.log('Profile updated to admin role.');
  }

  const { error: permErr } = await supabase
    .from('admin_permissions')
    .upsert({
      profile_id: user.id,
      can_manage_admins: true,
      can_manage_categories: true,
      can_manage_services: true,
      can_manage_providers: true,
      can_manage_bookings: true,
      can_manage_tickets: true,
      can_view_financials: true,
      updated_at: new Date().toISOString(),
    });

  if (permErr) {
    console.error('Admin permissions upsert error:', permErr);
  } else {
    console.log('Admin permissions granted.');
  }

  console.log('SUCCESS: Admin credentials created/updated successfully!');
}

seedAdmin();
