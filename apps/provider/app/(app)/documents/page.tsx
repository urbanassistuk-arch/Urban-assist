import { redirect } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { OWN_PROFILE_COLUMNS } from '@urban-assist/db';
import { OnboardingClient } from '../../../components/onboarding-client';

export const dynamic = 'force-dynamic';

export default async function DocumentsPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');
  const admin = createServiceRole();
  const [{ data: profile }, { data: docs }, { data: adminNote }] = await Promise.all([
    db.from('profiles').select(OWN_PROFILE_COLUMNS).eq('id', user.id).single(),
    db
      .from('provider_documents')
      .select('id, doc_type, storage_path, uploaded_at, issued_on, dbs_level, purged_at')
      .eq('provider_id', user.id),
    admin
      .from('provider_admin_notes')
      .select('note, created_at')
      .eq('provider_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const showAdminNote =
    (profile?.kyc_status === 'pending' || profile?.kyc_status === 'rejected') && adminNote?.note;

  // Providers approved before DBS became mandatory keep working (the app-shell gate in
  // ../layout.tsx still only requires id + selfie), so this is the only place they hear
  // about it. It is a prompt, not a wall.
  const todayIso = new Date().toISOString().slice(0, 10);
  const dbsCurrent = Boolean(
    profile?.dbs_verified_until && profile.dbs_verified_until >= todayIso,
  );
  const hasDbsUpload = (docs ?? []).some((d: { doc_type: string }) => d.doc_type === 'dbs');
  const showDbsPrompt = profile?.kyc_status === 'approved' && !dbsCurrent && !hasDbsUpload;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-24 lg:pb-10">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-ink">Documents</h1>
        <p className="text-sm text-muted">Your verification documents and KYC status.</p>
      </header>
      {showAdminNote && (
        <section className="rounded-xl border border-hairline bg-white p-4 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Admin feedback</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{adminNote.note}</p>
        </section>
      )}
      {showDbsPrompt && (
        <section className="rounded-xl border border-hairline bg-white p-4 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Add your DBS certificate</h2>
          <p className="mt-1 text-sm text-muted">
            Verification now includes a background check certificate. Your account is
            unaffected for now, and adding one lets us show customers you have been
            background checked.
          </p>
        </section>
      )}
      <OnboardingClient profile={profile} initialDocs={(docs as any) ?? []} />
    </div>
  );
}
