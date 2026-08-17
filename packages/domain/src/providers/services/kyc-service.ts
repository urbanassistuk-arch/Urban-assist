import type { SupabaseClient } from '@supabase/supabase-js';

export const REQUIRED_DOC_TYPES = ['id', 'selfie'] as const;

export interface KycSubmissionResult {
  /** Both required documents are present and unexpired. */
  complete: boolean;
  /** Always 'pending' — nothing here can approve. */
  status: 'pending';
  /** Required doc_types still missing or expired. */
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
 */
export async function submitProviderDocumentsForReview(
  db: SupabaseClient,
  admin: SupabaseClient,
  providerId: string,
): Promise<KycSubmissionResult> {
  const { data: docs, error } = await db
    .from('provider_documents')
    .select('doc_type, expires_at')
    .eq('provider_id', providerId);

  if (error || !docs) {
    throw error ?? new Error('Documents not found');
  }

  const today = new Date();
  const validTypes = new Set<string>();

  for (const doc of docs) {
    const notExpired = !doc.expires_at || new Date(doc.expires_at) > today;
    if (notExpired) {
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
