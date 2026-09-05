// Push the service catalogue from apps/customer/lib/services-data.ts into the
// remote Supabase project.
//
// Direction matters: the TypeScript file is the SOURCE OF TRUTH and the DB rows
// are the derived copy. The customer header search reads the TS array directly,
// while every catalogue page reads the DB — so the two only agree for as long as
// someone remembers to run this after editing the taxonomy.
//
// The local `supabase start` stack seeds ONE placeholder SKU (see supabase/seed.sql),
// not the real catalogue, so this drift cannot be covered by a *.db.test.ts in CI.
// `--check` is the substitute: it reports drift and writes nothing.
//
//   node scripts/seed-service-skus.mjs --check   # report drift, exit 1 if any
//   node scripts/seed-service-skus.mjs           # upsert the catalogue
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CHECK = process.argv.includes('--check') || process.argv.includes('--dry-run');
// CI seeds the local stack whose seed.sql carries one placeholder SKU
// (cleaning/standard-clean/2bed-flat) for provider_services. That row is an
// orphan by definition and not a drift; the flag reports it without failing.
// The manual remote run stays strict — an orphan there is bookable but
// unsearchable and must be looked at.
const ALLOW_ORPHANS = process.argv.includes('--allow-orphans');

// Derived from this file's location, not a hardcoded absolute path — the old
// `C:/workspace/urban-assist` literal made the script unrunnable on any other
// machine or checkout.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Target: process env first (CI seeds the local `supabase start` stack this way,
// so the quality gates measure the real catalogue instead of the one placeholder
// SKU in seed.sql), then the admin .env for the manual remote run.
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
  console.error('seed-service-skus: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (env or apps/admin/.env)');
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

const cats = await rest('service_categories?select=id,slug');
const catIdBySlug = new Map(cats.map((c) => [c.slug, c.id]));

/** Every leaf service in the TS taxonomy, keyed the way the DB uniquely keys it. */
function flatFromSource() {
  const out = new Map();
  for (const cat of CATS) {
    for (const sub of cat.subcategories ?? []) {
      for (const svc of sub.services ?? []) {
        out.set(`${cat.slug}/${sub.slug}/${svc.slug}`, { cat, sub, svc });
      }
    }
  }
  return out;
}

if (CHECK) {
  // Compare on the natural key rather than the surrogate id, so the report reads
  // the same way the URLs do.
  const rows = await rest(
    'service_skus?select=slug,name,is_active,subcategory:service_subcategories(slug,category:service_categories(slug))',
  );
  const live = new Map();
  for (const r of rows) {
    const key = `${r.subcategory?.category?.slug}/${r.subcategory?.slug}/${r.slug}`;
    live.set(key, r);
  }

  const source = flatFromSource();
  const missingInDb = [...source.keys()].filter((k) => !live.has(k));
  const inactiveInDb = [...source.keys()].filter((k) => live.get(k) && live.get(k).is_active === false);
  // Still bookable through the catalogue pages, but the header search — which
  // reads the TS array — no longer offers it.
  const orphanInDb = [...live.keys()].filter((k) => live.get(k).is_active !== false && !source.has(k));
  const renamed = [...source.entries()]
    .filter(([k, v]) => live.get(k) && live.get(k).name !== v.svc.name)
    .map(([k, v]) => `${k}: db "${live.get(k).name}" vs source "${v.svc.name}"`);

  console.log(`source: ${source.size} services · db: ${live.size} skus (${rows.filter((r) => r.is_active !== false).length} active)`);
  const report = [
    ['in source but MISSING from the DB (search offers it, the page 404s)', missingInDb],
    ['in source but INACTIVE in the DB (search offers it, the page hides it)', inactiveInDb],
    [
      ALLOW_ORPHANS
        ? 'active in the DB but ABSENT from source (allowed by --allow-orphans, not counted)'
        : 'active in the DB but ABSENT from source (bookable, unsearchable)',
      orphanInDb,
      ALLOW_ORPHANS,
    ],
    ['name differs between source and DB', renamed],
  ];
  let drift = 0;
  for (const [label, list, allowed] of report) {
    if (!list.length) continue;
    if (!allowed) drift += list.length;
    console.log(`\n${list.length} ${label}:`);
    for (const item of list.slice(0, 20)) console.log(`  - ${item}`);
    if (list.length > 20) console.log(`  … +${list.length - 20} more`);
  }
  if (drift) {
    console.log('\ncatalogue drift: FAIL — run `node scripts/seed-service-skus.mjs` to push the source of truth\n');
    process.exit(1);
  }
  console.log('\ncatalogue drift: OK (source and DB agree)\n');
  process.exit(0);
}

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
console.log(`seeded: ${subN} subcategories, ${skuN} skus`);
if (missing.length) console.log(`WARN categories not in DB (skipped): ${missing.join(', ')}`);
console.log('verify with: node scripts/seed-service-skus.mjs --check');
