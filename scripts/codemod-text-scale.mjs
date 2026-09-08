#!/usr/bin/env node
/**
 * codemod-text-scale.mjs (PR2 — run once, kept for audit).
 *
 * Pixel-identical rename of arbitrary text-[Npx] literals to the type-scale
 * tokens added in packages/ui/tailwind-preset.cjs (fontSize WITHOUT
 * line-height, so layout cannot shift).
 *
 * Exact string replace, prefix-preserving: `lg:text-[58px]` contains the
 * substring `text-[58px]`, so plain replace handles sm:/lg:/hover: prefixes,
 * template literals and cn() arguments without an AST. Hero display sizes
 * (42/44/52/64px) are intentionally left alone (the lint regex allows 4x+).
 *
 * Intentional visual deltas (no pixel-identical target — listed in the PR
 * body with before/after screenshots):
 *   text-[23px] x3 (+sm: x2 in the same strings) -> title-sm (22px)
 *   text-[12.5px]                               -> meta (12px)
 *   text-[34px] x3 (+sm: x2)                    -> display-xs (32px)
 *
 * Never touches packages/ui/src/globals.css (out of scope by extension).
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Roots default to the PR2 customer scope; pass roots as arguments to run elsewhere
// (PR7 ran it as `node scripts/codemod-text-scale.mjs apps/provider`).
const ROOTS = process.argv.length > 2 ? process.argv.slice(2) : ['apps/customer', 'packages/ui/src'];
const SKIP = /(node_modules|\.next|\.next-dev|wireframe|public[\/\\]images|\.test\.[tj]sx?$)/;
const EXT = /\.(tsx?|jsx?)$/;

const MAP = new Map([
  ['text-[58px]', 'text-display-lg'],
  ['text-[36px]', 'text-display'],
  ['text-[32px]', 'text-display-xs'],
  ['text-[30px]', 'text-display-sm'],
  ['text-[28px]', 'text-title-md'],
  ['text-[26px]', 'text-title'],
  ['text-[24px]', 'text-2xl'],
  ['text-[22px]', 'text-title-sm'],
  ['text-[20px]', 'text-xl'],
  ['text-[18px]', 'text-title-xs'],
  ['text-[17px]', 'text-lead'],
  ['text-[16px]', 'text-base'],
  ['text-[15px]', 'text-body'],
  ['text-[14px]', 'text-sm'],
  ['text-[13px]', 'text-body-sm'],
  ['text-[12px]', 'text-meta'],
  ['text-[11px]', 'text-caption'],
  // Intentional deltas (see header).
  ['text-[34px]', 'text-display-xs'],
  ['text-[23px]', 'text-title-sm'],
  ['text-[12.5px]', 'text-meta'],
]);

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

const dry = process.argv.includes('--dry-run');
const files = ROOTS.flatMap((r) => walk(r));
let touched = 0;
let replaced = 0;
const deltas = [];
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  let next = src;
  let n = 0;
  for (const [from, to] of MAP) {
    if (!next.includes(from)) continue;
    const count = next.split(from).length - 1;
    if (from === 'text-[34px]' || from === 'text-[23px]' || from === 'text-[12.5px]') {
      deltas.push(`${file.replace(/\\/g, '/')}: ${from} x${count} -> ${to}`);
    }
    next = next.split(from).join(to);
    n += count;
  }
  if (n > 0) {
    touched += 1;
    replaced += n;
    if (!dry) writeFileSync(file, next);
    console.log(`${dry ? '[dry] ' : ''}${file.replace(/\\/g, '/')}: ${n}`);
  }
}
console.log(`\n${touched} files, ${replaced} replacements${dry ? ' (dry run — nothing written)' : ''}`);
if (deltas.length) console.log('\nIntentional deltas (no pixel-identical target):\n' + deltas.join('\n'));
