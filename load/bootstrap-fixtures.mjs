import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { assertLoadTarget } from './target-guard.mjs';

const require = createRequire(import.meta.url);
const { createServerClient } = require(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../apps/customer/node_modules/@supabase/ssr'),
);

export const LOCAL_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
export const LOCAL_SUPABASE_SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

export const LOAD_IDS = {
  users: {
    customer: '99990000-0000-4000-8000-000000000101',
    provider: '99990000-0000-4000-8000-000000000102',
    customerDelete: '99990000-0000-4000-8000-000000000103',
    providerRegister: '99990000-0000-4000-8000-000000000104',
    providerKyc: '99990000-0000-4000-8000-000000000105',
    providerDelete: '99990000-0000-4000-8000-000000000106',
    admin: '99990000-0000-4000-8000-000000000107',
    adminLogin: '99990000-0000-4000-8000-000000000108',
    adminMfa: '99990000-0000-4000-8000-000000000109',
    adminPassword: '99990000-0000-4000-8000-000000000110',
    adminLogout: '99990000-0000-4000-8000-000000000111',
    adminStaffPatch: '99990000-0000-4000-8000-000000000112',
    adminStaffDelete: '99990000-0000-4000-8000-000000000113',
    customerChefReview: '99990000-0000-4000-8000-000000000114',
  },
  addressId: '99990000-0000-4000-8000-000000000201',
  providerServices: {
    cleaning: '99990000-0000-4000-8000-000000000301',
    electrical: '99990000-0000-4000-8000-000000000302',
  },
  bookings: {
    retryUnmatched: '99990000-0000-4000-8000-000000000401',
    customerReschedule: '99990000-0000-4000-8000-000000000402',
    customerCancel: '99990000-0000-4000-8000-000000000403',
    messagingActive: '99990000-0000-4000-8000-000000000404',
    reviewTarget: '99990000-0000-4000-8000-000000000405',
    providerJobStatus: '99990000-0000-4000-8000-000000000406',
    providerJobComplete: '99990000-0000-4000-8000-000000000407',
    providerJobPhoto: '99990000-0000-4000-8000-000000000408',
    providerCashConfirm: '99990000-0000-4000-8000-000000000409',
    offerAcceptBooking: '99990000-0000-4000-8000-000000000410',
    offerExpireBooking: '99990000-0000-4000-8000-000000000411',
    adminAssign: '99990000-0000-4000-8000-000000000412',
    adminReschedule: '99990000-0000-4000-8000-000000000413',
    adminStatusOverride: '99990000-0000-4000-8000-000000000414',
    adminPayoutHold: '99990000-0000-4000-8000-000000000415',
    adminRatedBooking: '99990000-0000-4000-8000-000000000416',
  },
  offers: {
    pendingAccept: '99990000-0000-4000-8000-000000000501',
    staleExpire: '99990000-0000-4000-8000-000000000502',
  },
  chefBookings: {
    quoted: '99990000-0000-4000-8000-000000000601',
    completed: '99990000-0000-4000-8000-000000000602',
  },
  reviewId: '99990000-0000-4000-8000-000000000701',
  ticketId: '99990000-0000-4000-8000-000000000801',
  reportId: '99990000-0000-4000-8000-000000000901',
  catalog: {
    categoryId: '99990000-0000-4000-8000-000000000c01',
    subcategoryId: '99990000-0000-4000-8000-000000000c02',
    skuId: '99990000-0000-4000-8000-000000000c03',
  },
  docs: {
    idDoc: '99990000-0000-4000-8000-000000000d01',
    selfieDoc: '99990000-0000-4000-8000-000000000d02',
    dbsDoc: '99990000-0000-4000-8000-000000000d03',
  },
  clientEvents: {
    jobStatus: '99990000-0000-4000-8000-00000000e101',
    jobComplete: '99990000-0000-4000-8000-00000000e102',
    jobPhoto: '99990000-0000-4000-8000-00000000e103',
  },
  ledgerAdjustmentId: '99990000-0000-4000-8000-00000000f101',
};

const SEED_CATALOG = {
  cleaningCategoryId: '29273704-1a18-41be-a2ac-f5adc7907733',
  electricalCategoryId: '4536993f-f03d-45f8-a1f5-9ecea25612b2',
  movingCategoryId: '63d4251a-4453-426f-b4ee-c98e0856260c',
  sku2BedFlatId: 'b2000000-0000-4000-8000-000000000001',
  trainingDocId: '40d561aa-d20d-4c54-a421-2b5f5ce48267',
  trainingQuizId: 'acf31e49-f95e-46a2-86ac-6d9609484b2c',
};

export const TEST_PASSWORD = 'LoadTestPassword!2026';
export const ADMIN_TEST_PASSWORD = 'LoadTestAdminPass!2026';

export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(input) {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >> bits) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

/** RFC 6238 SHA-1 6-digit TOTP code matching e2e/support/totp.ts. */
export function totpCode(secretBase32, atMs = Date.now()) {
  const counter = BigInt(Math.floor(atMs / 30_000));
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(counter);
  const digest = createHmac('sha1', decodeBase32(secretBase32)).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

function resolveSupabaseConfig(env = process.env) {
  const rawUrl = env.LOAD_SUPABASE_URL || 'http://127.0.0.1:54341';
  const target = assertLoadTarget(rawUrl, { env });
  const isLocal = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(target.host);

  const anonKey =
    env.LOAD_SUPABASE_ANON_KEY || (isLocal ? LOCAL_SUPABASE_ANON_KEY : '');
  const serviceRoleKey =
    env.LOAD_SUPABASE_SERVICE_ROLE_KEY || (isLocal ? LOCAL_SUPABASE_SERVICE_ROLE_KEY : '');

  if (!anonKey || !serviceRoleKey) {
    throw new Error(
      `[load/bootstrap] Remote Supabase host ${target.host} requires explicit LOAD_SUPABASE_ANON_KEY and LOAD_SUPABASE_SERVICE_ROLE_KEY.`,
    );
  }
  return {
    supabaseUrl: target.origin,
    anonKey,
    serviceRoleKey,
    isLocal,
  };
}

function ssrCookieClient(supabaseUrl, anonKey, appId) {
  const cookieName = `sb-${appId}-auth`;
  const jar = new Map();
  const client = createServerClient(supabaseUrl, anonKey, {
    cookieOptions: { name: cookieName },
    cookies: {
      getAll() {
        return Array.from(jar.entries()).map(([name, value]) => ({ name, value }));
      },
      setAll(toSet) {
        for (const { name, value, options } of toSet) {
          if (value === '' || options?.maxAge === 0) {
            jar.delete(name);
          } else {
            jar.set(name, value);
          }
        }
      },
    },
  });
  return {
    client,
    getCookieHeader() {
      return Array.from(jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
  };
}

async function listAllAuthUsers(adminDb) {
  const all = [];
  let page = 1;
  while (true) {
    const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const batch = data?.users ?? [];
    all.push(...batch);
    if (batch.length < 1000) break;
    page += 1;
  }
  return all;
}

async function deleteSyntheticUsers(adminDb) {
  const users = await listAllAuthUsers(adminDb);
  const loadIds = new Set(Object.values(LOAD_IDS.users));
  const targets = users.filter((u) => {
    const isLoadEmail = typeof u.email === 'string' && /^load\.[a-z0-9.]+@example\.com$/.test(u.email);
    return loadIds.has(u.id) || isLoadEmail;
  });
  for (let i = 0; i < targets.length; i += 20) {
    await Promise.allSettled(
      targets.slice(i, i + 20).map((u) => adminDb.auth.admin.deleteUser(u.id)),
    );
  }
}

async function upsertSyntheticUser(adminDb, existingUsers, spec) {
  const existing = existingUsers.find(
    (u) => u.id === spec.id || (u.email && u.email.toLowerCase() === spec.email.toLowerCase()),
  );
  if (existing) {
    const { data: updated, error: updErr } = await adminDb.auth.admin.updateUserById(existing.id, {
      email: spec.email,
      password: spec.password,
      email_confirm: true,
      ban_duration: 'none',
      ...(spec.phone ? { phone: spec.phone, phone_confirm: true } : {}),
      user_metadata: {
        role: spec.role,
        full_name: spec.fullName,
      },
    });
    if (updErr) {
      throw new Error(`updateUserById(${spec.email}) failed: ${updErr.message}`);
    }
    const { data: factorsData } = await adminDb.auth.admin.mfa.listFactors({ userId: existing.id });
    for (const f of factorsData?.factors ?? []) {
      await adminDb.auth.admin.mfa.deleteFactor({ id: f.id, userId: existing.id }).catch(() => {});
    }
    return { user: updated.user, id: existing.id };
  }

  const { data, error } = await adminDb.auth.admin.createUser({
    id: spec.id,
    email: spec.email,
    password: spec.password,
    email_confirm: true,
    ...(spec.phone ? { phone: spec.phone, phone_confirm: true } : {}),
    user_metadata: {
      role: spec.role,
      full_name: spec.fullName,
    },
  });
  if (error) {
    throw new Error(`createUser(${spec.email}) failed: ${error.message}`);
  }
  return { user: data.user, id: data.user.id };
}

async function mintCookieViaPassword(supabaseUrl, anonKey, appId, email, password, totpSecret = null) {
  const { client, getCookieHeader } = ssrCookieClient(supabaseUrl, anonKey, appId);
  const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr || !signInData.session) {
    throw new Error(`signInWithPassword(${email}, ${appId}) failed: ${signInErr?.message}`);
  }

  let factorId = null;
  let secret = totpSecret;

  if (appId === 'admin' && totpSecret !== false) {
    if (!totpSecret) {
      const { data: enrolled, error: enrollErr } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Urban Assist Load Admin',
      });
      if (enrollErr || !enrolled) {
        throw new Error(`mfa.enroll(${email}) failed: ${enrollErr?.message}`);
      }
      factorId = enrolled.id;
      secret = enrolled.totp.secret;
      const { data: challenge, error: chErr } = await client.auth.mfa.challenge({
        factorId,
      });
      if (chErr || !challenge) {
        throw new Error(`mfa.challenge(${email}) failed: ${chErr?.message}`);
      }
      const code = totpCode(secret);
      const { error: verErr } = await client.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      });
      if (verErr) {
        throw new Error(`mfa.verify(${email}) failed: ${verErr.message}`);
      }
    }
  }

  const cookie = getCookieHeader();
  if (!cookie) {
    throw new Error(`No SSR auth cookie minted for ${email} (${appId})`);
  }
  return { cookie, factorId, totpSecret: secret };
}

async function clearStoragePrefix(adminDb, bucket, prefix) {
  const toDelete = [];
  async function walk(dir) {
    const { data, error } = await adminDb.storage.from(bucket).list(dir, { limit: 1000 });
    if (error || !data) return;
    for (const item of data) {
      const itemPath = dir ? `${dir}/${item.name}` : item.name;
      if (item.id === null) {
        await walk(itemPath);
      } else {
        toDelete.push(itemPath);
      }
    }
  }
  await walk(prefix);
  for (let i = 0; i < toDelete.length; i += 100) {
    await adminDb.storage.from(bucket).remove(toDelete.slice(i, i + 100)).catch(() => {});
  }
}

export async function cleanupFixtures(env = process.env) {
  const { supabaseUrl, serviceRoleKey } = resolveSupabaseConfig(env);
  const adminDb = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const userIds = Object.values(LOAD_IDS.users);
  const allUsers = await listAllAuthUsers(adminDb);
  const dynamicStaffIds = allUsers
    .filter((u) => typeof u.email === 'string' && /^load\.staff\.[a-z0-9.]+@example\.com$/.test(u.email))
    .map((u) => u.id);
  const targetUserIds = Array.from(new Set([...userIds, ...dynamicStaffIds]));

  await Promise.all([
    clearStoragePrefix(adminDb, 'service-media', `sku/${LOAD_IDS.catalog.skuId}`),
    clearStoragePrefix(adminDb, 'service-media', `category/${LOAD_IDS.catalog.categoryId}`),
    clearStoragePrefix(adminDb, 'service-media', `subcategory/${LOAD_IDS.catalog.subcategoryId}`),
    clearStoragePrefix(adminDb, 'completion-photos', LOAD_IDS.bookings.providerJobComplete),
    clearStoragePrefix(adminDb, 'completion-photos', LOAD_IDS.bookings.providerJobPhoto),
    clearStoragePrefix(adminDb, 'provider_documents', 'load-test'),
  ]);

  const { data: loadBookings } = await adminDb
    .from('bookings')
    .select('id')
    .or(
      `customer_id.in.(${targetUserIds.join(',')}),provider_id.in.(${targetUserIds.join(',')})`,
    );
  const bookingIds = Array.from(
    new Set([...(loadBookings ?? []).map((b) => b.id), ...Object.values(LOAD_IDS.bookings)]),
  );

  const safeRun = async (builder) => {
    try {
      await builder;
    } catch {
      /* ignore non-fatal cleanup error */
    }
  };

  // Best-effort deletes in FK order
  const ops = [
    adminDb.from('stripe_webhook_events').delete().like('event_id', 'evt_load_%'),
    adminDb.from('fcm_tokens').delete().in('profile_id', targetUserIds),
    adminDb.from('fcm_tokens').delete().like('token', 'load-%'),
    adminDb.from('notifications').delete().in('profile_id', targetUserIds),
    adminDb.from('analytics_events').delete().in('profile_id', targetUserIds),
    adminDb.from('support_tickets').delete().in('raised_by', targetUserIds),
    adminDb.from('support_tickets').delete().eq('id', LOAD_IDS.ticketId),
    adminDb.from('user_reports').delete().in('reporter_id', targetUserIds),
    adminDb.from('user_reports').delete().eq('id', LOAD_IDS.reportId),
    adminDb.from('chef_reviews').delete().in('author_id', targetUserIds),
    adminDb.from('chef_bookings').delete().in('customer_id', targetUserIds),
    adminDb.from('reviews').delete().in('author_id', targetUserIds),
    adminDb.from('reviews').delete().in('target_id', targetUserIds),
    adminDb.from('provider_ledger').delete().in('provider_id', targetUserIds),
    adminDb.from('payouts').delete().in('provider_id', targetUserIds),
  ];
  for (const op of ops) {
    await safeRun(op);
  }

  if (bookingIds.length) {
    for (const table of [
      'booking_offers',
      'booking_messages',
      'provider_job_events',
      'payments',
      'reviews',
      'support_tickets',
    ]) {
      await safeRun(adminDb.from(table).delete().in('booking_id', bookingIds));
    }
    await safeRun(adminDb.from('bookings').delete().in('id', bookingIds));
  }

  for (const [table, col] of [
    ['availability_slots', 'provider_id'],
    ['time_off', 'provider_id'],
    ['provider_services', 'provider_id'],
    ['provider_service_areas', 'provider_id'],
    ['provider_location', 'provider_id'],
    ['provider_documents', 'provider_id'],
    ['provider_sensitive_details', 'provider_id'],
    ['provider_training_completions', 'provider_id'],
    ['provider_training_quiz_attempts', 'provider_id'],
    ['addresses', 'profile_id'],
    ['admin_user_roles', 'user_id'],
  ]) {
    await safeRun(adminDb.from(table).delete().in(col, targetUserIds));
  }

  await safeRun(adminDb.from('service_skus').delete().eq('id', LOAD_IDS.catalog.skuId));
  await safeRun(
    adminDb.from('service_subcategories').delete().eq('id', LOAD_IDS.catalog.subcategoryId),
  );
  await safeRun(adminDb.from('service_categories').delete().eq('id', LOAD_IDS.catalog.categoryId));

  await deleteSyntheticUsers(adminDb);
}

export async function bootstrapFixtures(env = process.env) {
  const config = resolveSupabaseConfig(env);
  const { supabaseUrl, anonKey, serviceRoleKey } = config;
  const adminDb = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Category ids come from a migration's gen_random_uuid(), so they differ on every
  // fresh stack; the hard-coded SEED_CATALOG values only match the stack they were
  // copied from. Resolve by slug and fall back to the constants if a slug is missing.
  // ponytail: training item ids are still hard-coded here and in api-manifest.json.
  const catRes = await adminDb
    .from('service_categories')
    .select('id, slug')
    .in('slug', ['cleaning', 'electrical', 'moving-services']);
  const catId = (slug) => catRes.data?.find((c) => c.slug === slug)?.id;
  SEED_CATALOG.cleaningCategoryId = catId('cleaning') ?? SEED_CATALOG.cleaningCategoryId;
  SEED_CATALOG.electricalCategoryId = catId('electrical') ?? SEED_CATALOG.electricalCategoryId;
  SEED_CATALOG.movingCategoryId = catId('moving-services') ?? SEED_CATALOG.movingCategoryId;

  // Clean prior synthetic state so every run starts from deterministic fixtures.
  await cleanupFixtures(env);

  const roleRowsRes = await adminDb.from('admin_roles').select('id, code');
  if (roleRowsRes.error) {
    throw new Error(`Failed reading admin_roles: ${roleRowsRes.error.message}`);
  }
  const roleIdByCode = new Map((roleRowsRes.data ?? []).map((r) => [r.code, r.id]));
  const superAdminRoleId = roleIdByCode.get('super_admin');
  const analystRoleId = roleIdByCode.get('analyst');
  if (!superAdminRoleId || !analystRoleId) {
    throw new Error('admin_roles missing super_admin or analyst');
  }

  // 1. Create disposable auth users
  const userSpecs = [
    {
      key: 'customer',
      id: LOAD_IDS.users.customer,
      email: 'load.customer@example.com',
      phone: '+447700990001',
      password: TEST_PASSWORD,
      role: 'customer',
      fullName: 'Load Customer',
    },
    {
      key: 'customerDelete',
      id: LOAD_IDS.users.customerDelete,
      email: 'load.customer.delete@example.com',
      phone: '+447700990003',
      password: TEST_PASSWORD,
      role: 'customer',
      fullName: 'Load Customer Delete',
    },
    {
      key: 'customerChefReview',
      id: LOAD_IDS.users.customerChefReview,
      email: 'load.customer.chefreview@example.com',
      phone: '+447700990007',
      password: TEST_PASSWORD,
      role: 'customer',
      fullName: 'Load Customer Chef Review',
    },
    {
      key: 'provider',
      id: LOAD_IDS.users.provider,
      email: 'load.provider@example.com',
      phone: '+447700990002',
      password: TEST_PASSWORD,
      role: 'provider',
      fullName: 'Load Provider',
    },
    {
      key: 'providerRegister',
      id: LOAD_IDS.users.providerRegister,
      email: 'load.provider.register@example.com',
      phone: '+447700990004',
      password: TEST_PASSWORD,
      role: 'provider',
      fullName: 'Load Provider Register',
    },
    {
      key: 'providerKyc',
      id: LOAD_IDS.users.providerKyc,
      email: 'load.provider.kyc@example.com',
      phone: '+447700990005',
      password: TEST_PASSWORD,
      role: 'provider',
      fullName: 'Load Provider KYC',
    },
    {
      key: 'providerDelete',
      id: LOAD_IDS.users.providerDelete,
      email: 'load.provider.delete@example.com',
      phone: '+447700990006',
      password: TEST_PASSWORD,
      role: 'provider',
      fullName: 'Load Provider Delete',
    },
    {
      key: 'admin',
      id: LOAD_IDS.users.admin,
      email: 'load.admin@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Super Admin',
    },
    {
      key: 'adminLogin',
      id: LOAD_IDS.users.adminLogin,
      email: 'load.admin.login@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Login Admin',
    },
    {
      key: 'adminMfa',
      id: LOAD_IDS.users.adminMfa,
      email: 'load.admin.mfa@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load MFA Admin',
    },
    {
      key: 'adminPassword',
      id: LOAD_IDS.users.adminPassword,
      email: 'load.admin.password@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Password Admin',
    },
    {
      key: 'adminLogout',
      id: LOAD_IDS.users.adminLogout,
      email: 'load.admin.logout@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Logout Admin',
    },
    {
      key: 'adminStaffPatch',
      id: LOAD_IDS.users.adminStaffPatch,
      email: 'load.admin.staffpatch@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Staff Patch Target',
    },
    {
      key: 'adminStaffDelete',
      id: LOAD_IDS.users.adminStaffDelete,
      email: 'load.admin.staffdelete@example.com',
      password: ADMIN_TEST_PASSWORD,
      role: 'admin',
      fullName: 'Load Staff Delete Target',
    },
  ];

  const existingAuthUsers = await listAllAuthUsers(adminDb);
  for (const spec of userSpecs) {
    const res = await upsertSyntheticUser(adminDb, existingAuthUsers, spec);
    if (res.id !== spec.id) {
      throw new Error(`Existing user ${spec.email} has unexpected id ${res.id} != ${spec.id}`);
    }
  }

  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);

  // 2. Ensure profiles state (uniform keys so PostgREST bulk upsert never pads NOT NULL columns with null)
  const makeProfile = (overrides) => ({
    id: overrides.id,
    role: overrides.role,
    full_name: overrides.full_name,
    email: overrides.email,
    phone: overrides.phone ?? null,
    kyc_status: overrides.kyc_status ?? 'pending',
    rating_avg: overrides.rating_avg ?? 0,
    rating_count: overrides.rating_count ?? 0,
    acceptance_rate: overrides.acceptance_rate ?? 1,
    is_online: overrides.is_online ?? false,
    last_seen_at: overrides.last_seen_at ?? null,
    stripe_account_id: overrides.stripe_account_id ?? null,
    business_name: overrides.business_name ?? null,
    years_experience: overrides.years_experience ?? 0,
    bio: overrides.bio ?? null,
    travel_radius_miles: overrides.travel_radius_miles ?? 10,
    registration_completed: overrides.registration_completed ?? true,
    is_blocked: overrides.is_blocked ?? false,
    bg_consent: overrides.bg_consent ?? false,
    notification_prefs: {},
    dbs_verified_until: overrides.dbs_verified_until ?? null,
    kyc_decided_at: overrides.kyc_decided_at ?? null,
  });

  const profileUpserts = [
    makeProfile({
      id: LOAD_IDS.users.customer,
      role: 'customer',
      full_name: 'Load Customer',
      email: 'load.customer@example.com',
      phone: '447700990001',
    }),
    makeProfile({
      id: LOAD_IDS.users.customerDelete,
      role: 'customer',
      full_name: 'Load Customer Delete',
      email: 'load.customer.delete@example.com',
      phone: '447700990003',
    }),
    makeProfile({
      id: LOAD_IDS.users.customerChefReview,
      role: 'customer',
      full_name: 'Load Customer Chef Review',
      email: 'load.customer.chefreview@example.com',
      phone: '447700990007',
    }),
    makeProfile({
      id: LOAD_IDS.users.provider,
      role: 'provider',
      full_name: 'Load Provider',
      email: 'load.provider@example.com',
      phone: '447700990002',
      kyc_status: 'approved',
      rating_avg: 4.9,
      rating_count: 10,
      acceptance_rate: 0.98,
      is_online: true,
      last_seen_at: nowIso,
      travel_radius_miles: 15,
      bg_consent: true,
      dbs_verified_until: '2027-12-31',
      kyc_decided_at: nowIso,
      stripe_account_id: 'acct_load_provider',
    }),
    makeProfile({
      id: LOAD_IDS.users.providerRegister,
      role: 'provider',
      full_name: 'Load Provider Register',
      email: 'load.provider.register@example.com',
      phone: '447700990004',
      registration_completed: false,
    }),
    makeProfile({
      id: LOAD_IDS.users.providerKyc,
      role: 'provider',
      full_name: 'Load Provider KYC',
      email: 'load.provider.kyc@example.com',
      phone: '447700990005',
      bg_consent: true,
    }),
    makeProfile({
      id: LOAD_IDS.users.providerDelete,
      role: 'provider',
      full_name: 'Load Provider Delete',
      email: 'load.provider.delete@example.com',
      phone: '447700990006',
    }),
    makeProfile({
      id: LOAD_IDS.users.admin,
      role: 'admin',
      full_name: 'Load Super Admin',
      email: 'load.admin@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminLogin,
      role: 'admin',
      full_name: 'Load Login Admin',
      email: 'load.admin.login@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminMfa,
      role: 'admin',
      full_name: 'Load MFA Admin',
      email: 'load.admin.mfa@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminPassword,
      role: 'admin',
      full_name: 'Load Password Admin',
      email: 'load.admin.password@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminLogout,
      role: 'admin',
      full_name: 'Load Logout Admin',
      email: 'load.admin.logout@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminStaffPatch,
      role: 'admin',
      full_name: 'Load Staff Patch Target',
      email: 'load.admin.staffpatch@example.com',
    }),
    makeProfile({
      id: LOAD_IDS.users.adminStaffDelete,
      role: 'admin',
      full_name: 'Load Staff Delete Target',
      email: 'load.admin.staffdelete@example.com',
    }),
  ];
  const profRes = await adminDb.from('profiles').upsert(profileUpserts, { onConflict: 'id' });
  if (profRes.error) throw new Error(`profiles upsert failed: ${profRes.error.message}`);

  // 3. Assign admin_user_roles
  const adminRolesRes = await adminDb.from('admin_user_roles').upsert(
    [
      { user_id: LOAD_IDS.users.admin, role_id: superAdminRoleId },
      { user_id: LOAD_IDS.users.adminLogin, role_id: analystRoleId },
      { user_id: LOAD_IDS.users.adminMfa, role_id: analystRoleId },
      { user_id: LOAD_IDS.users.adminPassword, role_id: analystRoleId },
      { user_id: LOAD_IDS.users.adminLogout, role_id: analystRoleId },
      { user_id: LOAD_IDS.users.adminStaffPatch, role_id: analystRoleId },
      { user_id: LOAD_IDS.users.adminStaffDelete, role_id: analystRoleId },
    ],
    { onConflict: 'user_id,role_id' },
  );
  if (adminRolesRes.error) throw new Error(`admin_user_roles upsert failed: ${adminRolesRes.error.message}`);

  // 4. Mint @supabase/ssr session cookies
  const customerSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'customer',
    'load.customer@example.com',
    TEST_PASSWORD,
  );
  const customerDeleteSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'customer',
    'load.customer.delete@example.com',
    TEST_PASSWORD,
  );
  const customerChefReviewSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'customer',
    'load.customer.chefreview@example.com',
    TEST_PASSWORD,
  );
  const providerSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'provider',
    'load.provider@example.com',
    TEST_PASSWORD,
  );
  const providerRegisterSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'provider',
    'load.provider.register@example.com',
    TEST_PASSWORD,
  );
  const providerKycSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'provider',
    'load.provider.kyc@example.com',
    TEST_PASSWORD,
  );
  const providerDeleteSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'provider',
    'load.provider.delete@example.com',
    TEST_PASSWORD,
  );
  const adminSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin@example.com',
    ADMIN_TEST_PASSWORD,
  );
  // Enroll verified factor on adminLogin so POST /api/auth/login returns mfa_required without creating stale factors
  await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin.login@example.com',
    ADMIN_TEST_PASSWORD,
  );
  // Enroll factor for adminMfa, then open a fresh aal1 session for POST /api/auth/mfa/verify
  const adminMfaEnrolled = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin.mfa@example.com',
    ADMIN_TEST_PASSWORD,
  );
  const adminMfaAal1 = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin.mfa@example.com',
    ADMIN_TEST_PASSWORD,
    false,
  );
  const adminPasswordSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin.password@example.com',
    ADMIN_TEST_PASSWORD,
  );
  const adminLogoutSession = await mintCookieViaPassword(
    supabaseUrl,
    anonKey,
    'admin',
    'load.admin.logout@example.com',
    ADMIN_TEST_PASSWORD,
  );

  // 5. Seed synthetic address, catalog target for media upload, provider config, documents & ledger
  await adminDb.from('addresses').upsert(
    {
      id: LOAD_IDS.addressId,
      profile_id: LOAD_IDS.users.customer,
      label: 'Load Home',
      line1: '14 Upper Street',
      city: 'London',
      postcode: 'N1 0PQ',
      lat: 51.538,
      lng: -0.1025,
      is_default: true,
    },
    { onConflict: 'id' },
  );

  await adminDb.from('provider_location').upsert(
    {
      provider_id: LOAD_IDS.users.provider,
      lat: 51.538,
      lng: -0.1025,
      updated_at: nowIso,
      recorded_at: nowIso,
      source: 'gps',
    },
    { onConflict: 'provider_id' },
  );

  await adminDb.from('provider_services').upsert(
    [
      {
        id: LOAD_IDS.providerServices.cleaning,
        provider_id: LOAD_IDS.users.provider,
        category_id: SEED_CATALOG.cleaningCategoryId,
        sku_id: SEED_CATALOG.sku2BedFlatId,
        title: 'Load Test 2-bed flat clean',
        price_pence: 4500,
        duration_mins: 120,
        is_active: true,
      },
      {
        id: LOAD_IDS.providerServices.electrical,
        provider_id: LOAD_IDS.users.provider,
        category_id: SEED_CATALOG.electricalCategoryId,
        sku_id: null,
        title: 'Load Test Electrical Check',
        price_pence: 6500,
        duration_mins: 60,
        is_active: true,
      },
    ],
    { onConflict: 'id' },
  );

  await adminDb.from('provider_service_areas').insert([
    {
      provider_id: LOAD_IDS.users.provider,
      category_id: SEED_CATALOG.cleaningCategoryId,
      postcode_pattern: 'N1',
    },
  ]);

  const availRes = await adminDb.from('availability_slots').insert(
    [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      provider_id: LOAD_IDS.users.provider,
      weekday,
      start_time: '00:00:00',
      end_time: '23:59:59',
    })),
  );
  if (availRes.error) throw new Error(`availability_slots insert failed: ${availRes.error.message}`);

  await adminDb.from('provider_ledger').upsert(
    {
      id: LOAD_IDS.ledgerAdjustmentId,
      provider_id: LOAD_IDS.users.provider,
      kind: 'adjustment',
      amount_pence: 50_000_000,
      note: 'Load test balance for settlement',
      actor_user_id: LOAD_IDS.users.admin,
    },
    { onConflict: 'id' },
  );

  // Synthetic hidden catalog item for POST /api/services/media
  await adminDb.from('service_categories').upsert(
    {
      id: LOAD_IDS.catalog.categoryId,
      slug: 'load-test-hidden-category',
      name: 'Load Test Category',
      min_price_pence: 2000,
      max_price_pence: 10000,
      sort_order: 9999,
      requires_start_otp: false,
      is_customer_visible: false,
    },
    { onConflict: 'id' },
  );
  await adminDb.from('service_subcategories').upsert(
    {
      id: LOAD_IDS.catalog.subcategoryId,
      category_id: LOAD_IDS.catalog.categoryId,
      slug: 'load-test-hidden-sub',
      name: 'Load Test Subcategory',
      sort_order: 9999,
      is_active: true,
    },
    { onConflict: 'id' },
  );
  await adminDb.from('service_skus').upsert(
    {
      id: LOAD_IDS.catalog.skuId,
      subcategory_id: LOAD_IDS.catalog.subcategoryId,
      slug: 'load-test-hidden-sku',
      name: 'Load Test SKU',
      min_price_pence: 2500,
      max_price_pence: 5000,
      duration_mins: 60,
      sort_order: 9999,
      is_active: true,
    },
    { onConflict: 'id' },
  );

  // Provider KYC storage files + document rows for providerKyc
  await Promise.all([
    adminDb.storage
      .from('provider_documents')
      .upload(`load-test/${LOAD_IDS.users.providerKyc}/id.png`, PNG_1X1, {
        contentType: 'image/png',
        upsert: true,
      }),
    adminDb.storage
      .from('provider_documents')
      .upload(`load-test/${LOAD_IDS.users.providerKyc}/selfie.png`, PNG_1X1, {
        contentType: 'image/png',
        upsert: true,
      }),
    adminDb.storage
      .from('provider_documents')
      .upload(`load-test/${LOAD_IDS.users.providerKyc}/dbs.png`, PNG_1X1, {
        contentType: 'image/png',
        upsert: true,
      }),
  ]);
  await adminDb.from('provider_documents').upsert(
    [
      {
        id: LOAD_IDS.docs.idDoc,
        provider_id: LOAD_IDS.users.providerKyc,
        doc_type: 'id',
        storage_path: `load-test/${LOAD_IDS.users.providerKyc}/id.png`,
      },
      {
        id: LOAD_IDS.docs.selfieDoc,
        provider_id: LOAD_IDS.users.providerKyc,
        doc_type: 'selfie',
        storage_path: `load-test/${LOAD_IDS.users.providerKyc}/selfie.png`,
      },
      {
        id: LOAD_IDS.docs.dbsDoc,
        provider_id: LOAD_IDS.users.providerKyc,
        doc_type: 'dbs',
        storage_path: `load-test/${LOAD_IDS.users.providerKyc}/dbs.png`,
        issued_on: todayIso,
        dbs_level: 'enhanced',
      },
    ],
    { onConflict: 'id' },
  );

  // 6. Seed bookings across required states
  const dayOffset = (offsetHours, durMins = 120) => {
    const start = optsFixedDate(offsetHours);
    const end = new Date(start.getTime() + durMins * 60_000);
    return { scheduled_at: start.toISOString(), ends_at: end.toISOString() };
  };
  function optsFixedDate(offsetHours) {
    // Align future bookings around 10:00 UTC so Europe/London never spans midnight
    const base = new Date();
    base.setUTCHours(10, 0, 0, 0);
    return new Date(base.getTime() + offsetHours * 3_600_000);
  }
  const makeBooking = (id, shortCode, status, opts = {}) => {
    const times = dayOffset(opts.offsetHours ?? 240, opts.duration_mins ?? 120);
    return {
      id,
      short_code: shortCode,
      customer_id: LOAD_IDS.users.customer,
      provider_id: opts.provider_id === undefined ? LOAD_IDS.users.provider : opts.provider_id,
      category_id: opts.category_id ?? SEED_CATALOG.cleaningCategoryId,
      provider_service_id:
        opts.provider_service_id === undefined ? LOAD_IDS.providerServices.cleaning : opts.provider_service_id,
      service_sku_id: opts.service_sku_id === undefined ? SEED_CATALOG.sku2BedFlatId : opts.service_sku_id,
      address_id: LOAD_IDS.addressId,
      scheduled_at: times.scheduled_at,
      ends_at: times.ends_at,
      status,
      price_pence: 4500,
      base_price_pence: 4500,
      vat_pence: 900,
      total_pence: 5400,
      payment_method: opts.payment_method ?? 'cash',
      wallet_applied_pence: 0,
      duration_mins: 120,
      discount_pence: 0,
      cancel_refund_manual: false,
      notes: 'Load test seeded booking',
    };
  };

  const bookingRows = [
    makeBooking(LOAD_IDS.bookings.retryUnmatched, 'LD-B401', 'unmatched', {
      offsetHours: 240,
      provider_id: null,
      provider_service_id: null,
      service_sku_id: null,
      category_id: SEED_CATALOG.movingCategoryId,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.customerReschedule, 'LD-B402', 'pending_match', {
      offsetHours: 264,
      provider_id: null,
    }),
    makeBooking(LOAD_IDS.bookings.customerCancel, 'LD-B403', 'cancelled', {
      offsetHours: 288,
      provider_id: null,
    }),
    makeBooking(LOAD_IDS.bookings.messagingActive, 'LD-B404', 'assigned', {
      offsetHours: 48,
    }),
    makeBooking(LOAD_IDS.bookings.reviewTarget, 'LD-B405', 'completed', {
      offsetHours: -72,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.providerJobStatus, 'LD-B406', 'assigned', {
      offsetHours: 72,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.providerJobComplete, 'LD-B407', 'in_progress', {
      offsetHours: 2,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.providerJobPhoto, 'LD-B408', 'completed', {
      offsetHours: -24,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.providerCashConfirm, 'LD-B409', 'in_progress', {
      offsetHours: 6,
      payment_method: 'cash',
    }),
    makeBooking(LOAD_IDS.bookings.offerAcceptBooking, 'LD-B410', 'pending_match', {
      offsetHours: 432,
      provider_id: null,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.offerExpireBooking, 'LD-B411', 'pending_match', {
      offsetHours: 456,
      provider_id: null,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.adminAssign, 'LD-B412', 'pending_match', {
      offsetHours: 504,
      provider_id: null,
    }),
    makeBooking(LOAD_IDS.bookings.adminReschedule, 'LD-B413', 'pending_match', {
      offsetHours: 528,
      provider_id: null,
    }),
    makeBooking(LOAD_IDS.bookings.adminStatusOverride, 'LD-B414', 'in_progress', {
      offsetHours: 10,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.adminPayoutHold, 'LD-B415', 'completed', {
      offsetHours: -96,
      payment_method: 'card',
    }),
    makeBooking(LOAD_IDS.bookings.adminRatedBooking, 'LD-B416', 'completed', {
      offsetHours: -120,
      payment_method: 'card',
    }),
  ];
  const bookingsRes = await adminDb.from('bookings').upsert(bookingRows, { onConflict: 'id' });
  if (bookingsRes.error) throw new Error(`bookings upsert failed: ${bookingsRes.error.message}`);

  const cashPayRes = await adminDb.from('payments').insert({
    booking_id: LOAD_IDS.bookings.providerCashConfirm,
    method: 'cash',
    amount_pence: 5400,
    vat_pence: 900,
    status: 'pending',
  });
  if (cashPayRes.error) throw new Error(`payments insert failed: ${cashPayRes.error.message}`);

  // 7. Seed offers, chef_bookings, review, ticket, report
  const offersRes = await adminDb.from('booking_offers').upsert(
    [
      {
        id: LOAD_IDS.offers.pendingAccept,
        booking_id: LOAD_IDS.bookings.offerAcceptBooking,
        provider_id: LOAD_IDS.users.provider,
        status: 'pending',
        rank: 1,
        offered_at: nowIso,
        responds_by: new Date(Date.now() + 3600_000).toISOString(),
        resolved_by_system: false,
      },
      {
        id: LOAD_IDS.offers.staleExpire,
        booking_id: LOAD_IDS.bookings.offerExpireBooking,
        provider_id: LOAD_IDS.users.provider,
        status: 'pending',
        rank: 1,
        offered_at: new Date(Date.now() - 7200_000).toISOString(),
        responds_by: new Date(Date.now() - 3600_000).toISOString(),
        resolved_by_system: false,
      },
    ],
    { onConflict: 'id' },
  );
  if (offersRes.error) throw new Error(`booking_offers upsert failed: ${offersRes.error.message}`);

  const chefRes = await adminDb.from('chef_bookings').upsert(
    [
      {
        id: LOAD_IDS.chefBookings.quoted,
        customer_id: LOAD_IDS.users.customer,
        event_type: 'dinner_party',
        event_date: '2027-06-25',
        time_slot: 'dinner',
        guest_count: 8,
        cuisine: ['British'],
        dishes_count: 4,
        venue_type: 'home_kitchen',
        helpers_count: 1,
        address: '14 Upper Street, London',
        status: 'quoted',
        quoted_price_pence: 35000,
      },
      {
        id: LOAD_IDS.chefBookings.completed,
        customer_id: LOAD_IDS.users.customerChefReview,
        event_type: 'dinner_party',
        event_date: '2026-10-10',
        time_slot: 'dinner',
        guest_count: 6,
        cuisine: ['British'],
        dishes_count: 3,
        venue_type: 'home_kitchen',
        helpers_count: 1,
        address: '14 Upper Street, London',
        status: 'completed',
        quoted_price_pence: 28000,
      },
    ],
    { onConflict: 'id' },
  );
  if (chefRes.error) throw new Error(`chef_bookings upsert failed: ${chefRes.error.message}`);

  const reviewRes = await adminDb.from('reviews').upsert(
    {
      id: LOAD_IDS.reviewId,
      booking_id: LOAD_IDS.bookings.adminRatedBooking,
      author_id: LOAD_IDS.users.customer,
      target_id: LOAD_IDS.users.provider,
      direction: 'customer_to_provider',
      rating: 4,
      comment: 'Load test seeded review for admin quality action',
    },
    { onConflict: 'id' },
  );
  if (reviewRes.error) throw new Error(`reviews upsert failed: ${reviewRes.error.message}`);

  const ticketRes = await adminDb.from('support_tickets').upsert(
    {
      id: LOAD_IDS.ticketId,
      raised_by: LOAD_IDS.users.customer,
      booking_id: LOAD_IDS.bookings.messagingActive,
      category: 'general',
      description: 'Load test seeded support ticket for admin ops',
      status: 'open',
      priority: 'normal',
    },
    { onConflict: 'id' },
  );
  if (ticketRes.error) throw new Error(`support_tickets upsert failed: ${ticketRes.error.message}`);

  const reportRes = await adminDb.from('user_reports').upsert(
    {
      id: LOAD_IDS.reportId,
      reporter_id: LOAD_IDS.users.customer,
      target_type: 'review',
      target_id: LOAD_IDS.reviewId,
      reason: 'Load test seeded open report for moderation endpoint',
      status: 'open',
    },
    { onConflict: 'id' },
  );
  if (reportRes.error) throw new Error(`user_reports upsert failed: ${reportRes.error.message}`);

  // Seed training quiz question IDs check
  const quizQuestionsRes = await adminDb
    .from('training_quiz_questions')
    .select('id, correct_index')
    .eq('item_id', SEED_CATALOG.trainingQuizId)
    .eq('is_active', true)
    .order('sort_order');

  return {
    config,
    ids: LOAD_IDS,
    quizAnswers: (quizQuestionsRes.data ?? []).map((q) => ({
      questionId: q.id,
      selectedIndex: q.correct_index,
    })),
    auth: {
      customer: customerSession.cookie,
      customerDelete: customerDeleteSession.cookie,
      customerChefReview: customerChefReviewSession.cookie,
      provider: providerSession.cookie,
      providerRegister: providerRegisterSession.cookie,
      providerKyc: providerKycSession.cookie,
      providerDelete: providerDeleteSession.cookie,
      admin: adminSession.cookie,
      adminMfa: adminMfaAal1.cookie,
      adminPassword: adminPasswordSession.cookie,
      adminLogout: adminLogoutSession.cookie,
      adminMfaMeta: {
        factorId: adminMfaEnrolled.factorId,
        totpSecret: adminMfaEnrolled.totpSecret,
      },
    },
    cleanup: () => cleanupFixtures(env),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv.includes('--cleanup') ? 'cleanup' : 'bootstrap';
  if (mode === 'cleanup') {
    await cleanupFixtures();
    console.log('[load/bootstrap] cleanup complete');
  } else {
    const res = await bootstrapFixtures();
    console.log(
      JSON.stringify(
        {
          ok: true,
          supabaseUrl: res.config.supabaseUrl,
          users: Object.keys(res.ids.users).length,
          bookings: Object.keys(res.ids.bookings).length,
          quizQuestionCount: res.quizAnswers.length,
        },
        null,
        2,
      ),
    );
  }
}
