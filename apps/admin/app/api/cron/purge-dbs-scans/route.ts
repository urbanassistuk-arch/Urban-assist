// Build-time guard: this route reads CRON_SECRET — never import from client code.
import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createServiceRole } from '@urban-assist/db/server';

export const dynamic = 'force-dynamic';

/**
 * Delete stored DBS certificates once the vetting decision they supported is old.
 *
 * A DBS certificate is a criminal-records document. Keeping the scan forever in a
 * bucket with no retention policy means the platform accumulates images of people's
 * criminal-record disclosures long after the only decision they informed has been
 * made. What the business actually needs afterwards is the FACT of the check — the
 * level, the issue date, and profiles.dbs_verified_until, all of which survive this.
 *
 * Only the file goes. The row stays so the admin screen can still show "checked,
 * certificate purged on <date>" rather than "this provider uploaded nothing", and so
 * the approval guard can tell a purged certificate apart from a missing one.
 */
const RETENTION_DAYS = 30;
// ponytail: fixed window, and a batch cap so one run cannot stall on a backlog.
// Make RETENTION_DAYS an env var if legal wants a different number.
const BATCH = 200;

export async function GET(req: NextRequest) {
  return handlePurge(req);
}

export async function POST(req: NextRequest) {
  return handlePurge(req);
}

function bearerMatches(header: string | null, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  const given = header ?? '';
  // Equal-length buffers required; compare lengths first, then constant-time.
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

async function handlePurge(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'cron_not_configured' }, { status: 503 });
  }
  if (!bearerMatches(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const db = createServiceRole();
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString();

    // profiles.kyc_decided_at is stamped by admin_set_provider_vetting on every
    // decision, so it is the only timestamp that marks "an admin has finished with
    // this certificate". !inner keeps the embedded filter as a real join.
    const { data: due, error: readErr } = await db
      .from('provider_documents')
      .select('id, storage_path, provider:profiles!inner(kyc_decided_at)')
      .eq('doc_type', 'dbs')
      .is('purged_at', null)
      .not('storage_path', 'is', null)
      .lt('provider.kyc_decided_at', cutoff)
      .limit(BATCH);

    if (readErr) throw readErr;
    if (!due || due.length === 0) {
      return NextResponse.json({ ok: true, purged: 0 });
    }

    const paths = due.map((d) => d.storage_path as string);
    const { error: storageErr } = await db.storage.from('provider_documents').remove(paths);
    if (storageErr) throw storageErr;

    // Only flagged as purged once the files are actually gone — a failed remove
    // must leave the rows for the next run rather than lose track of the files.
    const { error: updateErr } = await db
      .from('provider_documents')
      .update({ storage_path: null, purged_at: new Date().toISOString() })
      .in(
        'id',
        due.map((d) => d.id),
      );
    if (updateErr) throw updateErr;

    return NextResponse.json({ ok: true, purged: paths.length });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
