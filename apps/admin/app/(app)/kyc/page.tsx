import Link from 'next/link';
import { requireAdminPermission } from '@/lib/admin-auth';
import { ShieldCheck, ChevronRight } from 'lucide-react';
import { EmptyDeskIcon } from '@/components/icons/koboyo';
import {
  PageHeader,
  TableTile,
  StatusChip,
  BentoEmpty,
} from '@/components/bento';

export const dynamic = 'force-dynamic';

export default async function KYCQueuePage() {
  // profiles.email is service_role-only (20260901091221); the session client 42501s here.
  const { db } = await requireAdminPermission('can_manage_kyc');
  // `kyc_status = 'pending'` alone is not a review queue. It is also the schema
  // default (0001_schema.sql), so every abandoned signup — no name, no email, no
  // documents — sat here forever with nothing to action. Require a finished
  // registration and at least one uploaded document, so a row in this list always
  // means there is something to look at. provider_documents!inner filters to
  // profiles having >= 1 document without duplicating the parent row.
  const { data: pending } = await db
    .from('profiles')
    .select('id, full_name, email, created_at, provider_documents!inner(id)')
    .eq('role', 'provider')
    .eq('kyc_status', 'pending')
    .eq('registration_completed', true)
    .order('created_at', { ascending: false });

  const count = pending?.length ?? 0;

  return (
    <div>
      <PageHeader
        title="KYC Review Queue"
        subtitle={`${count} provider${count !== 1 ? 's' : ''} pending verification.`}
        action={<ShieldCheck className="h-5 w-5 text-muted" aria-hidden />}
      />

      {!pending || pending.length === 0 ? (
        <TableTile>
          <BentoEmpty icon={EmptyDeskIcon} message="All clear — no pending KYC reviews." />
        </TableTile>
      ) : (
        <TableTile>
          {pending.map((p) => (
            <Link
              href={`/kyc/${p.id}`}
              key={p.id}
              className="flex items-center justify-between gap-3 px-5 py-3 min-h-[44px] hover:bg-bg/60 transition-colors"
            >
              {/* `??` missed the real case: an abandoned registration leaves full_name
                  as '' and email as null, so the row rendered as a blank strip with
                  nothing but a status chip — unidentifiable and unsearchable. Use `||`
                  so empty strings fall back too, and always show something addressable. */}
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink text-sm truncate">
                  {p.full_name || 'Unnamed provider'}
                </p>
                <p className="text-xs text-muted font-mono truncate">
                  {p.email || `no email · ${p.id.slice(0, 8)}`}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusChip tone="accent">Awaiting review</StatusChip>
                <ChevronRight className="h-4 w-4 text-muted shrink-0" aria-hidden />
              </div>
            </Link>
          ))}
        </TableTile>
      )}
    </div>
  );
}

