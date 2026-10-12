import * as React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { getProviderKyc } from '@urban-assist/domain/admin';
import { ChevronLeft } from 'lucide-react';
import { logAdminAction } from '@/lib/admin-audit';
import { ReviewActions } from './review-actions';

export const dynamic = 'force-dynamic';

export default async function KYCReviewDetail(props: { params: Promise<{ providerId: string }> }) {
  const params = await props.params;
  const sessionDb = await getSupabaseServer();
  // profiles.email is service_role-only (20260901091221); the session client 42501s here.
  const db = createServiceRole();

  // 1. Fetch provider details & documents using domain service
  let kycData;
  try {
    kycData = await getProviderKyc(sessionDb, params.providerId, db);
  } catch (e) {
    notFound();
  }

  const { profile, documents } = kycData;
  if (!profile) notFound();

  // 2. Fetch all other pending KYC providers for the left-hand sidebar queue
  // Same filter as the /kyc list — the sidebar must not show a different queue
  // from the page the admin arrived on.
  const { data: queue } = await db
    .from('profiles')
    .select('id, full_name, email, provider_documents!inner(id)')
    .eq('role', 'provider')
    .eq('kyc_status', 'pending')
    .eq('registration_completed', true)
    .order('created_at', { ascending: false });

  // 3. Generate signed URLs for documents to display in browser
  // storage_path is null once the retention cron has purged a DBS scan; signing null
  // throws, and the reviewer needs "purged", not "could not generate a URL".
  const documentsWithUrls = await Promise.all((documents || []).map(async (doc: any) => {
    if (!doc.storage_path) return { ...doc, signedUrl: null };
    const { data: signData } = await db.storage
      .from('provider_documents')
      .createSignedUrl(doc.storage_path, 3600);
    return {
      ...doc,
      signedUrl: signData?.signedUrl || null,
    };
  }));

  // Identity-document reads are audited (PR2): which admin minted URLs for
  // which documents. getProviderKyc already enforced the permission.
  const signedIds = documentsWithUrls.filter((d: any) => d.signedUrl).map((d: any) => d.id);
  if (signedIds.length) {
    const { data: { user } } = await sessionDb.auth.getUser();
    if (user) {
      void logAdminAction(db, user, {
        action: 'KYC_DOCUMENT_VIEW',
        entityType: 'provider',
        entityId: params.providerId,
        context: { document_ids: signedIds, via: 'page' },
      });
    }
  }

  return (
    <div className="h-full flex flex-col -mx-4 lg:-mx-8 -my-6">
      {/* Mobile back link */}
      <div className="lg:hidden bg-white border-b border-hairline p-4 flex items-center gap-3">
        <Link href="/kyc" className="text-ink">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-bold text-ink text-sm">KYC: {profile.full_name}</h1>
          <p className="text-[11px] text-muted">{profile.email}</p>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel: Desktop Verification Queue List */}
        <aside className="hidden lg:flex w-72 shrink-0 flex-col border-r border-hairline bg-white">
          <div className="p-4 border-b border-hairline bg-bg/20">
            <h2 className="font-bold text-ink text-sm">Pending KYC Queue ({queue?.length ?? 0})</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {queue?.map((q) => (
              <Link
                key={q.id}
                href={`/kyc/${q.id}`}
                className={`block p-3 rounded-xl transition ${
                  q.id === profile.id
                    ? 'bg-ink text-bg font-semibold'
                    : 'text-ink hover:bg-hairline/30'
                }`}
              >
                <div className="text-xs truncate">{q.full_name || 'Unnamed'}</div>
                <div className={`text-[11px] truncate ${q.id === profile.id ? 'text-bg/85' : 'text-muted'}`}>
                  {q.email}
                </div>
              </Link>
            ))}
          </div>
        </aside>

        {/* Center Panel: High Resolution Document Preview */}
        <main className="flex-1 flex flex-col bg-bg/50 relative overflow-hidden">
          <ReviewActions
            providerId={profile.id}
            documents={documentsWithUrls}
            profileName={profile.full_name}
            profileEmail={profile.email}
          />
        </main>
      </div>
    </div>
  );
}
