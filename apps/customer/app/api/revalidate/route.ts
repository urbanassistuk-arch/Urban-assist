// Build-time guard: this route reads REVALIDATE_SECRET — never import from client code.
import 'server-only';
import { bearerMatches } from '@urban-assist/utils/bearer';
import { NextResponse } from 'next/server';
import { readJson } from '@urban-assist/utils';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

// Cross-app cache invalidation (PR3). The admin app is a separate deployment,
// so its revalidatePath() can never reach this app's data cache; after a
// catalogue, promo or platform-setting write it POSTs the tags here instead.
// Only the tags below exist; anything else is a 400 rather than a silent no-op.
const TAGS = ['catalog-tree', 'homepage-data', 'chef-social-proof', 'platform-settings'] as const;

const Schema = z.object({ tags: z.array(z.enum(TAGS)).min(1).max(TAGS.length) });

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: 'revalidate_not_configured' }, { status: 503 });
  if (!bearerMatches(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_tags' }, { status: 400 });

  const tags = Array.from(new Set(parsed.data.tags));
  for (const tag of tags) revalidateTag(tag, 'max');
  return NextResponse.json({ ok: true, revalidated: tags });
}
