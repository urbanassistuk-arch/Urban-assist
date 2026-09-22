import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Every document type the platform knows about.
 *
 * Kept separate from REQUIRED_DOC_TYPES on purpose. ProviderAppPRD.md anticipates
 * insurance / certification / gas_safe here, and `issued_on` exists for exactly that.
 * If the two were aliases, adding one of those would silently make it mandatory for
 * every provider and every approval would start raising.
 */
export const PROVIDER_DOC_TYPES = ['id', 'selfie', 'dbs'] as const;
export type ProviderDocType = (typeof PROVIDER_DOC_TYPES)[number];

/** Types a provider must have on file before an admin can approve them. */
export const REQUIRED_DOC_TYPES = [
  'id',
  'selfie',
  'dbs',
] as const satisfies readonly ProviderDocType[];

/**
 * A DBS certificate carries no statutory expiry date — the Disclosure and Barring
 * Service issues it as a snapshot, and only the Update Service can say whether it is
 * still current. Treating one as valid for a year is platform policy, in line with
 * how UK home-services marketplaces handle it.
 *
 * The authoritative copy of this number lives in SQL (admin_set_provider_vetting,
 * migration 20260922104500), which is what actually gates approval. This constant
 * drives the provider-facing "is my submission complete" check and the admin's
 * validity chip; the two must agree.
 */
export const DBS_VALIDITY_MONTHS = 12;

/** ISO date (YYYY-MM-DD) this DBS certificate stops counting as current. */
export function dbsValidUntil(issuedOn: string): string {
  const [year, month, day] = issuedOn.slice(0, 10).split('-').map(Number);
  // Month overflow rolls the year, so 2026-01-31 + 12 months is 2027-01-31.
  return new Date(Date.UTC(year, month - 1 + DBS_VALIDITY_MONTHS, day))
    .toISOString()
    .slice(0, 10);
}

// ponytail: UTC day boundary, not Europe/London. A window measured in months does not
// care about one hour; swap for a tz-aware date if anything here ever becomes same-day.
function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface DocumentRow {
  doc_type: string;
  expires_at: string | null;
  issued_on: string | null;
  purged_at: string | null;
  storage_path: string | null;
}

/** Does this row still count as a valid instance of its document type? */
function isCurrent(doc: DocumentRow, today: string): boolean {
  // A purged row is the record of a past check, not a live document — the scan is
  // gone, so there is nothing for an admin to review.
  if (doc.purged_at || !doc.storage_path) return false;

  // Date-only comparison. `new Date(expires_at) > new Date()` parsed a `date` column
  // to midnight UTC and compared it against a wall-clock instant, so a document
  // expiring today read as already expired.
  if (doc.expires_at && doc.expires_at.slice(0, 10) < today) return false;

  if (doc.doc_type === 'dbs') {
    if (!doc.issued_on) return false;
    if (dbsValidUntil(doc.issued_on) < today) return false;
  }

  return true;
}

export interface KycSubmissionResult {
  /** All required documents are present and current. */
  complete: boolean;
  /** Always 'pending' — nothing here can approve. */
  status: 'pending';
  /** Required doc_types still missing, expired or purged. */
  missing: string[];
}

/**
 * Record a provider's document submission and put them in the review queue.
 *
 * This function used to APPROVE. It counted the uploaded doc_types, and if it saw
 * an 'id' and a 'selfie' it wrote kyc_status = 'approved' with the service-role
 * client — so a provider approved their own KYC by uploading two files, whatever
 * those files actually were. It happened: one live provider passed an invoice PDF
 * as their government ID and came out approved. Nobody ever looked.
 *
 * Two further consequences, both observed in production data. Approvals made this
 * way bypass admin_set_provider_vetting, which is what writes
 * audit.admin_action_logs — so the vetting log contained nothing but logins while
 * providers were being approved. And because approval was instant, real providers
 * left the `kyc_status = 'pending'` queue the moment they submitted, so the admin
 * review queue only ever accumulated abandoned registrations.
 *
 * Presence of a file is not evidence of identity. This now only reports whether
 * the submission is complete; 'approved' is reachable exclusively through
 * admin_set_provider_vetting, by a super_admin or ops_admin, and that path is
 * audited.
 *
 * Note what this deliberately does NOT do: it does not decide whether a DBS
 * certificate is genuine, current with the Update Service, or the right level for
 * the work. Those are human judgements on a criminal-records document. All this
 * reports is that a provider has claimed one and the claim has not lapsed.
 */
export async function submitProviderDocumentsForReview(
  db: SupabaseClient,
  admin: SupabaseClient,
  providerId: string,
): Promise<KycSubmissionResult> {
  const { data: docs, error } = await db
    .from('provider_documents')
    .select('doc_type, expires_at, issued_on, purged_at, storage_path')
    .eq('provider_id', providerId);

  if (error || !docs) {
    throw error ?? new Error('Documents not found');
  }

  const today = todayIso();
  const validTypes = new Set<string>();

  for (const doc of docs as DocumentRow[]) {
    if (isCurrent(doc, today)) {
      validTypes.add(doc.doc_type);
    }
  }

  const missing = REQUIRED_DOC_TYPES.filter((t) => !validTypes.has(t));

  // Always 'pending', including a resubmission from an already-approved provider:
  // new identity documents are a new claim and have to be looked at again.
  const { error: updateErr } = await admin
    .from('profiles')
    .update({ kyc_status: 'pending' })
    .eq('id', providerId);

  if (updateErr) {
    throw updateErr;
  }

  return { complete: missing.length === 0, status: 'pending', missing };
}
