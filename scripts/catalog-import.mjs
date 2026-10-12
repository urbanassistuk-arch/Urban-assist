// One-time import of the service catalogue fixture into a Supabase project.
//
// Direction flipped in PR5 (admin 16-module plan): the DATABASE is the source
// of truth and the admin app edits it. apps/customer/lib/services-data.ts is
// kept only as the initial fixture (and the static fallback when the DB is
// unreachable). Re-running this against a populated project would overwrite
// admin edits, so it refuses unless the catalogue is empty or --force is given.
//
//   node scripts/catalog-import.mjs           # import into an EMPTY catalogue
//   node scripts/catalog-import.mjs --force   # overwrite (CI's disposable local stack)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FORCE = process.argv.includes('--force');

// Derived from this file's location, not a hardcoded absolute path.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Target: process env first (CI seeds the local `supabase start` stack this
// way), then the admin .env for a manual run.
let envFile = '';
try {
  envFile = readFileSync(`${ROOT}/apps/admin/.env`, 'utf8');
} catch {
  envFile = '';
}
const get = (k) =>
  process.env[k] ??
  envFile.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '');
const URL_BASE = get('NEXT_PUBLIC_SUPABASE_URL');
const KEY = get('SUPABASE_SERVICE_ROLE_KEY');
if (!URL_BASE || !KEY) {
  console.error('catalog-import: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (env or apps/admin/.env)');
  process.exit(2);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

// Extract and eval the SERVICE_CATEGORIES array literal (trusted local data).
const src = readFileSync(`${ROOT}/apps/customer/lib/services-data.ts`, 'utf8');
const start = src.indexOf('[', src.indexOf('SERVICE_CATEGORIES'));
const end = src.indexOf('\n];', start);
const CATS = eval(src.slice(start, end + 2));

async function rest(path, opts = {}) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: H, ...opts });
  if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`);
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}
const upsert = (table, onConflict, row) =>
  rest(`${table}?on_conflict=${onConflict}&select=id`, {
    method: 'POST',
    headers: { ...H, Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });

// Refuse to clobber a live catalogue. seed.sql's single placeholder SKU counts
// as "not empty" on purpose: CI passes --force because that stack is disposable.
const existing = await rest('service_skus?select=id&limit=2');
if (existing.length > 0 && !FORCE) {
  console.error(
    `catalog-import: the catalogue already has rows (${existing.length}+ SKUs). The DB is the source of truth now —\n` +
      '  edit it in the admin app. Pass --force only for a disposable stack; it overwrites names, copy, prices and order.',
  );
  process.exit(1);
}

const cats = await rest('service_categories?select=id,slug');
const catIdBySlug = new Map(cats.map((c) => [c.slug, c.id]));

let subN = 0, skuN = 0, missing = [];
for (const cat of CATS) {
  const categoryId = catIdBySlug.get(cat.slug);
  if (!categoryId) { missing.push(cat.slug); continue; }
  let so = 0;
  for (const sub of cat.subcategories ?? []) {
    const [subRow] = await upsert('service_subcategories', 'category_id,slug', {
      category_id: categoryId,
      slug: sub.slug,
      name: sub.name,
      description: sub.description ?? null,
      icon: sub.icon ?? null,
      sort_order: sub.sortOrder ?? ++so,
    });
    subN++;
    let sso = 0;
    for (const svc of sub.services ?? []) {
      await upsert('service_skus', 'subcategory_id,slug', {
        subcategory_id: subRow.id,
        slug: svc.slug,
        name: svc.name,
        description: svc.description ?? null,
        min_price_pence: svc.minPricePence ?? 0,
        max_price_pence: svc.maxPricePence ?? 0,
        duration_mins: svc.durationMins ?? null,
        is_popular: !!svc.isPopular,
        sort_order: ++sso,
      });
      skuN++;
    }
  }
}
console.log(`imported: ${subN} subcategories, ${skuN} skus${FORCE ? ' (--force)' : ''}`);
if (missing.length) console.log(`WARN categories not in DB (skipped): ${missing.join(', ')}`);
