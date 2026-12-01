import type { NextRequest} from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { extractErrorMessage, isUuid, readJson, safeRouteError } from '@urban-assist/utils';
import { getProviderKyc } from '@urban-assist/domain/admin';

import { getAuthErrorStatus, requireAdminPermission } from '../../../../lib/admin-auth';
import { logAdminAction } from '../../../../lib/admin-audit';
import { getRequestContext } from '../../../../lib/request-context';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'provider_not_found' }, { status: 404 });
  try {
    const db = await getSupabaseServer();
    const data = await getProviderKyc(db, params.id, createServiceRole());

    // Generate signed URLs for private files in provider_documents bucket
    const documentsWithUrls = await Promise.all((data.documents || []).map(async (doc: any) => {
      // Purged DBS scans have no storage_path left to sign.
      if (!doc.storage_path) return { ...doc, signedUrl: null };
      const { data: signData } = await db.storage
        .from('provider_documents')
        .createSignedUrl(doc.storage_path, 3600);
      return {
        ...doc,
        signedUrl: signData?.signedUrl || null,
      };
    }));

    // Identity documents are the most sensitive read in the panel: record who
    // minted URLs for which documents (PR2). getProviderKyc already enforced
    // the permission, so the user is a verified admin here.
    const signed = documentsWithUrls.filter((d: any) => d.signedUrl).map((d: any) => d.id);
    if (signed.length) {
      const { data: { user } } = await db.auth.getUser();
      if (user) {
        await logAdminAction(createServiceRole(), user, {
          action: 'KYC_DOCUMENT_VIEW',
          entityType: 'provider',
          entityId: params.id,
          context: { document_ids: signed, via: 'api' },
        });
      }
    }

    return NextResponse.json({
      profile: data.profile,
      documents: documentsWithUrls,
    });
  } catch (e: unknown) {
    const raw = extractErrorMessage(e).trim();
    const status = raw === 'forbidden' ? 403 : raw === 'unauthorized' || raw === 'mfa_required' ? 401 : 404;
    const message = safeRouteError(e, 'kyc_load_failed');
    if (message === 'kyc_load_failed') console.error('[admin/kyc/id] GET failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}

const ActionSchema = z.object({
  action: z.enum(['approve', 'reject', 'request_documents']),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!isUuid(params.id)) return NextResponse.json({ error: 'provider_not_found' }, { status: 404 });
  try {
    const { db, user } = await requireAdminPermission('can_manage_kyc');

    const json = await readJson(req);
    if (!json.ok) return json.response;
    const parsed = ActionSchema.safeParse(json.body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

    const requestContext = getRequestContext(req);
    const { data, error } = await (db as any).rpc('admin_set_provider_vetting', {
      p_provider_id: params.id,
      p_action: parsed.data.action,
      p_reason: parsed.data.reason ?? '',
      p_actor_user_id: user.id,
      p_ip_address: requestContext.ipAddress,
      p_user_agent: requestContext.userAgent,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, vettingStatus: data });
  } catch (e: unknown) {
    const status = getAuthErrorStatus(e) ?? 400;
    const message = safeRouteError(e, 'kyc_action_failed');
    if (message === 'kyc_action_failed') console.error('[admin/kyc/id] POST failed:', e);
    return NextResponse.json({ error: message }, { status });
  }
}
