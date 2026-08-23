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
 * Scope: apps/customer + packages/ui ONLY. apps/provider and apps/admin share
 * the preset and this README but their violation counts are unmeasured; a
 * repo-wide gate would fail CI on day one on code this plan never audited.
 * Widen deliberately (measure first), never silently.
 *
 * Thresholds start at the measured 2026-08-23 counts and only ratchet DOWN.
 * Lower a number when you fix violations; never raise one to make CI pass.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['apps/customer', 'packages/ui'];
const SKIP = /(node_modules|\.next|\.next-dev|wireframe|public[\/\\]images|\.test\.[tj]sx?$)/;
const EXT = /\.(tsx?|jsx?)$/;

const THRESHOLDS = {
  tinyText: 3, // README: text-[10px]/text-[9px] banned (11px floor). Remaining: hero.tsx:108 desktop + two avatar-initials circles (sized to circle, judgement calls).
  offMenuShadow: 27, // README: shadow-sm|md|lg|xl|xs|inner off-menu. Was 33 pre-Phase-5; wizard panels moved to shadow-card.
  rounded3xl: 13, // README: no rounded-3xl. All counted sites are desktop-tree today.
  rawGlobalZ: 0, // preset zIndex tokens exist; fixed/sticky layers must use them. Local stacking contexts (z-10..30 inside relative parents) are allowed.
  hardcodedTabbarClearance: 0, // use --tabbar-clearance, never bare 3rem.
  googleFontsLink: 0, // next/font self-hosts; a <link> to fonts.googleapis.com is a regression.
};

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

const files = ROOTS.flatMap((r) => (statSync(r).existsSync?.() ?? statSync(r).isDirectory() ? walk(r) : []));

const findings = { tinyText: [], offMenuShadow: [], rounded3xl: [], rawGlobalZ: [], hardcodedTabbarClearance: [], googleFontsLink: [] };

for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    const ln = i + 1;
    const loc = `${file.replace(/\\/g, '/')}:${ln}`;
    if (/text-\[(9|10)px\]/.test(line)) findings.tinyText.push(loc);
    if (/shadow-(sm|md|lg|xl|xs|inner)\b/.test(line)) {
      // shadow-card / shadow-hero / shadow-* custom tokens do not match the regex above.
      findings.offMenuShadow.push(loc);
    }
    if (/rounded-3xl\b/.test(line)) findings.rounded3xl.push(loc);
    if (/\bz-(4\d|5\d|[67]\d)\b/.test(line) && !/focus:z-50/.test(line) && !/\babsolute\b|\brelative\b/.test(line)) {
      // Global layers (fixed/sticky) must use named tokens. The sr-only skip
      // link's focus:z-50 is a documented exception (must top even modals).
      if (/\bfixed\b|\bsticky\b/.test(line)) findings.rawGlobalZ.push(`${loc} (global layer)`);
    }
    if (/bottom-\[?[^"'`\]]*['"`]3rem/.test(line) || /calc\(3rem/.test(line)) findings.hardcodedTabbarClearance.push(loc);
    if (/<link\b[^>]*fonts\.googleapis\.com/.test(line)) findings.googleFontsLink.push(loc);
  });
}

let failed = false;
for (const [rule, hits] of Object.entries(findings)) {
  const over = hits.length > THRESHOLDS[rule];
  if (hits.length || over) {
    console.log(`\n${rule}: ${hits.length}/${THRESHOLDS[rule]}${over ? '  ❌ OVER THRESHOLD' : ''}`);
    for (const h of hits.slice(0, 12)) console.log('   ' + h);
    if (hits.length > 12) console.log(`   … +${hits.length - 12} more`);
  }
  if (over) failed = true;
}
console.log(failed ? '\ndesign-lint: FAIL\n' : '\ndesign-lint: OK (at or under all ratchet thresholds)\n');
process.exit(failed ? 1 : 0);
