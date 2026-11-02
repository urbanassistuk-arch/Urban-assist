#!/usr/bin/env node
/**
 * design-lint — mechanical enforcement of packages/ui/README.md rules.
 *
 * "These are enforced in review" was enforced by nobody; between the 2026-08-05
 * mobile plan and 2026-08-23 every one of these rules re-drifted. This gate
 * exists so that cannot happen silently again. Same idiom as the CI static job
 * that runs `pnpm -r typecheck` / `pnpm -r lint` — enforced, not advisory
 * (next.config.js sets eslint.ignoreDuringBuilds, so a build will never catch
 * these).
 *
 * Scope: apps/customer + packages/ui (measured 2026-08-23) and apps/provider
 * (measured 2026-09-07). apps/admin shares the preset and this README but its
 * violation counts are unmeasured; a repo-wide gate would fail CI on day one on
 * code this plan never audited. Widen deliberately (measure first), never silently.
 *
 * Thresholds start at the measured 2026-08-23 counts and only ratchet DOWN.
 * Lower a number when you fix violations; never raise one to make CI pass.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = /(node_modules|\.next|\.next-dev|wireframe|public[\/\\]images|\.test\.[tj]sx?$)/;
const EXT = /\.(tsx?|jsx?)$/;

const THRESHOLDS = {
  tinyText: 3, // README: text-[10px]/text-[9px] banned (11px floor). Remaining: hero.tsx:108 desktop + two avatar-initials circles (sized to circle, judgement calls).
  offMenuShadow: 27, // README: shadow-sm|md|lg|xl|xs|inner off-menu. Was 33 pre-Phase-5; wizard panels moved to shadow-card.
  rounded3xl: 13, // README: no rounded-3xl. All counted sites are desktop-tree today.
  rawGlobalZ: 0, // preset zIndex tokens exist; fixed/sticky layers must use them. Local stacking contexts (z-10..30 inside relative parents) are allowed.
  hardcodedTabbarClearance: 0, // use --tabbar-clearance, never bare 3rem.
  googleFontsLink: 0, // next/font self-hosts; a <link> to fonts.googleapis.com is a regression.
  // PR1 gates (ratcheted at main-today counts; green on landing — ratchet to 0 in the noted PR).
  arbitraryTextSize: 0, // PR2 done (type-scale codemod, 392 sites).
  rawHex: 0, // PR2 done (tone map, stripe-appearance, avatar tokens, promo tints).
  whiteOnInk: 0, // PR2 done (text-bg on dark surfaces, 14 sites).
  linkWrapsButton: 0, // PR2 done (LinkButton, 15 sites).
  capsLiteral: 0, // PR5 done (/saved deleted — the % OFF template is gone).
  tapWithSmallMinH: 0, // PR3 done (tap floor owns the height, 13 sites).
  // Floto usability audit 2026-09-21 #2: the home page rendered 12 distinct
  // font sizes because raw Tailwind defaults (text-sm 14px, text-base 16px)
  // sat beside the preset's own tokens (text-body-sm 13px, text-body 15px).
  // Scoped to the home surface (HOME_SURFACE below) and already at 0 there —
  // widen the file list only after measuring the new files.
  legacyTextSize: 0,
};

const THRESHOLDS_PROVIDER = {
  tinyText: 0,
  offMenuShadow: 10,
  rounded3xl: 0,
  rawGlobalZ: 0,
  hardcodedTabbarClearance: 0,
  googleFontsLink: 0,
  legacyTextSize: 0, // rule is scoped to the customer home surface; nothing here matches
  arbitraryTextSize: 0, // PR7 done (codemod over apps/provider, 52 sites)
  rawHex: 0, // PR7 done (login bg-[#F9F9F9] -> bg-bg)
  whiteOnInk: 1,
  linkWrapsButton: 2, // PR3 done (-2: offers-list, offer-detail)
  capsLiteral: 7, // PR4 done (-2: job-detail-client swipe labels)
  tapWithSmallMinH: 0,
};

const POOLS = {
  customer: { roots: ['apps/customer', 'packages/ui'], thresholds: THRESHOLDS },
  provider: { roots: ['apps/provider'], thresholds: THRESHOLDS_PROVIDER },
};

const poolOf = (f) => (f.replace(/\\/g, '/').startsWith('apps/provider/') ? 'provider' : 'customer');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (SKIP.test(p)) continue;
    if (st.isDirectory()) walk(p, out);
    else if (EXT.test(name)) out.push(p);
  }
  return out;
}

const files = Object.values(POOLS)
  .flatMap((p) => p.roots)
  .flatMap((r) => (statSync(r).existsSync?.() ?? statSync(r).isDirectory() ? walk(r) : []));

const mk = () => ({
  tinyText: [],
  offMenuShadow: [],
  rounded3xl: [],
  rawGlobalZ: [],
  hardcodedTabbarClearance: [],
  googleFontsLink: [],
  arbitraryTextSize: [],
  rawHex: [],
  whiteOnInk: [],
  linkWrapsButton: [],
  capsLiteral: [],
  tapWithSmallMinH: [],
  legacyTextSize: [],
});

const findings = { customer: mk(), provider: mk() };

// New-rule scope: tsx under apps/customer + packages/ui/src + apps/provider.
const isNewRuleFile = (f) => {
  const n = f.replace(/\\/g, '/');
  return n.endsWith('.tsx') && (n.startsWith('apps/customer/') || n.startsWith('packages/ui/src/') || n.startsWith('apps/provider/'));
};
// Everything that renders on `/` (both UA trees). `text-sm`/`text-base`/… are
// raw Tailwind defaults, NOT scale tokens: use text-body-sm (13) / text-body
// (15). See packages/ui/README.md.
const HOME_SURFACE = [
  'apps/customer/app/(dashboard)/page.tsx',
  'apps/customer/components/hero.tsx',
  'apps/customer/components/chef-banner.tsx',
  'apps/customer/components/category-grid.tsx',
  'apps/customer/components/featured-services.tsx',
  'apps/customer/components/trending-rail.tsx',
  'apps/customer/components/why-us.tsx',
  'apps/customer/components/become-provider-section.tsx',
  'apps/customer/components/testimonials.tsx',
  'apps/customer/components/book-again.tsx',
  'apps/customer/components/footer.tsx',
  'apps/customer/components/site-header.tsx',
  'apps/customer/components/mobile-home.tsx',
  'apps/customer/components/ui/gradient-card.tsx',
  'apps/customer/components/postcode-gate.tsx',
];
const LEGACY_TEXT = new Set(['text-sm', 'text-base', 'text-lg', 'text-xl', 'text-xs']);
// A focused <input> under 16px makes iOS Safari zoom the page, so text-base on
// a form control is deliberate, not drift. Avatar initials are sized to their
// circle, same judgement call as the tinyText exclusions.
const hasLegacyText = (line) =>  line.split(/[^A-Za-z0-9-]+/).some((t) => LEGACY_TEXT.has(t)) &&  !(line.includes('<input') || line.includes('placeholder:') || line.includes('ReviewAvatar'));

const RAW_HEX_EXCL = [/globals\.css$/, /service-image\.tsx$/, /global-error\.tsx$/, /footer\.tsx$/, /app\/layout\.tsx$/, /opengraph-image\.tsx$/, /lib\/services-data\.ts$/, /lib\/catalog\.ts$/, /\[service\]\/page\.tsx$/, /chef-.*\.tsx$/, /\.test\./,
  // Native splash / status-bar colours: Capacitor reads literal hex, no CSS tokens reach it.
  /capacitor\.config\.ts$/];
const CHEF_ARBITRARY_EXCL = [/\/services\/chef-on-demand\//];
const CAPS_ALLOW = new Set(['VAT', 'DPA', 'GBP', 'UK', 'FAQ', 'OTP', 'ID', 'AC', 'GDPR', 'SW1A']);
const CAPS_RE = /(^|[>'"`\s])[A-Z][A-Z0-9]*( [A-Z0-9%!&]{2,})+(?=[<'"`\s$])/;
const POSTCODE_RE = /[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/;
function capsHit(line) {
  let s = line;
  const ci = s.indexOf('//');
  if (ci >= 0 && !s.slice(0, ci).includes('https:')) s = s.slice(0, ci);
  s = s.replace(/\{\/\*.*?\*\/\}/g, '');
  const t = s.trim();
  if (!t || t.startsWith('*') || t.includes('*/')) return null;
  if (/<path\b/.test(s) || /d="M/.test(s)) return null;
  if (POSTCODE_RE.test(s)) return null;
  // The known live defect is a template literal, not a JSX text node, and the
  // plan regex cannot see it (no trailing word after OFF) — flag it directly.
  if (/%\s*OFF\b/.test(s) || /\}\s*OFF\b/.test(s)) return 'off-literal';
  const m = s.match(CAPS_RE);
  if (!m) return null;
  const tokens = m[0].trim().replace(/^[>'"`]+/, '').split(/[\s%!&]+/).filter(Boolean).map((w) => w.replace(/[^A-Z0-9]/g, ''));
  if (tokens.length && tokens.every((w) => CAPS_ALLOW.has(w))) return null;
  return m[0].trim().slice(0, 60);
}

for (const file of files) {
  const pool = poolOf(file);
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    const ln = i + 1;
    const loc = `${file.replace(/\\/g, '/')}:${ln}`;
    if (/text-\[(9|10)px\]/.test(line)) findings[pool].tinyText.push(loc);
    if (/shadow-(sm|md|lg|xl|xs|inner)\b/.test(line)) {
      // shadow-card / shadow-hero / shadow-* custom tokens do not match the regex above.
      findings[pool].offMenuShadow.push(loc);
    }
    if (/rounded-3xl\b/.test(line)) findings[pool].rounded3xl.push(loc);
    if (/\bz-(4\d|5\d|[67]\d)\b/.test(line) && !/focus:z-50/.test(line) && !/\babsolute\b|\brelative\b/.test(line)) {
      // Global layers (fixed/sticky) must use named tokens. The sr-only skip
      // link's focus:z-50 is a documented exception (must top even modals).
      if (/\bfixed\b|\bsticky\b/.test(line)) findings[pool].rawGlobalZ.push(`${loc} (global layer)`);
    }
    if (/bottom-\[?[^"'`\]]*['"`]3rem/.test(line) || /calc\(3rem/.test(line)) findings[pool].hardcodedTabbarClearance.push(loc);
    if (/<link\b[^>]*fonts\.googleapis\.com/.test(line)) findings[pool].googleFontsLink.push(loc);
    const nf = file.replace(/\\/g, '/');
    if (isNewRuleFile(file)) {
      if (!CHEF_ARBITRARY_EXCL.some((re) => re.test(nf)) && /text-\[(1[1-9]|2[0-9]|3[0-9])(\.5)?px\]/.test(line))
        findings[pool].arbitraryTextSize.push(loc);
      if (/bg-ink[^"'`]*text-white|text-white[^"'`]*bg-ink/.test(line)) findings[pool].whiteOnInk.push(loc);
      if (/\btap\b[^"'`]*min-h-(10|11)\b/.test(line)) findings[pool].tapWithSmallMinH.push(loc);
      if (HOME_SURFACE.includes(nf) && hasLegacyText(line)) findings[pool].legacyTextSize.push(loc);
      if (/<Link[^>]*>\s*<Button/.test(line)) findings[pool].linkWrapsButton.push(`${loc} (same-line)`);
      const caps = capsHit(line);
      if (caps) findings[pool].capsLiteral.push(`${loc} (${caps})`);
      if (!RAW_HEX_EXCL.some((re) => re.test(nf) || re.test(file))) {
        let hx = line;
        const c2 = hx.indexOf('//');
        if (c2 >= 0) hx = hx.slice(0, c2);
        hx = hx.replace(/\{\/\*.*?\*\/\}/g, '');
        if (/#[0-9A-Fa-f]{6}\b/.test(hx)) findings[pool].rawHex.push(loc);
      }
      // rawHex also covers the .ts tone file (why-us-reasons.ts) — the
      // tsx-only scope above would miss it. Placed outside the tsx guard.
    }
    if (/\.ts$/.test(nf) && !/\.tsx$/.test(nf) && (nf.startsWith('apps/customer/') || nf.startsWith('packages/ui/src/') || nf.startsWith('apps/provider/')) && !nf.includes('.test.') && !RAW_HEX_EXCL.some((re) => re.test(nf))) {
      let hx = line;
      const c2 = hx.indexOf('//');
      if (c2 >= 0) hx = hx.slice(0, c2);
      hx = hx.replace(/\{\/\*.*?\*\/\}/g, '');
      if (/#[0-9A-Fa-f]{6}\b/.test(hx)) findings[pool].rawHex.push(loc);
    }
  });
}
// Pair phase for linkWrapsButton: a line ending in an opening Link tag whose
// next non-blank line starts with Button. Same-line hits already counted above.
for (const file of files) {
  if (!isNewRuleFile(file)) continue;
  const pool = poolOf(file);
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/<Link[^>]*>\s*<Button/.test(line)) return;
    if (/<Link[^>]*>\s*$/.test(line)) {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === '') j += 1;
      if (j < lines.length && /^\s*<Button/.test(lines[j])) {
        findings[pool].linkWrapsButton.push(`${file.replace(/\\/g, '/')}:${i + 1}+${j + 1} (pair)`);
      }
    }
  });
}

let failed = false;
for (const [poolName, pool] of Object.entries(POOLS)) {
  const poolFindings = findings[poolName];
  for (const [rule, hits] of Object.entries(poolFindings)) {
    const threshold = pool.thresholds[rule] ?? 0;
    const over = hits.length > threshold;
    if (hits.length || over) {
      console.log(`\n${poolName}/${rule}: ${hits.length}/${threshold}${over ? '  ❌ OVER THRESHOLD' : ''}`);
      for (const h of hits.slice(0, 12)) console.log('   ' + h);
      if (hits.length > 12) console.log(`   … +${hits.length - 12} more`);
    }
    if (over) failed = true;
  }
}
console.log(failed ? '\ndesign-lint: FAIL\n' : '\ndesign-lint: OK (at or under all ratchet thresholds)\n');
process.exit(failed ? 1 : 0);
