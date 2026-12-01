import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { adminMfaRateLimit } from '@urban-assist/integrations/redis';
import { readJson } from '@urban-assist/utils';
import {
  auditAdminLogin,
  auditAdminSessionEvent,
  getAdminMembership,
} from '../../../../../lib/admin-login';

const Schema = z.object({
  factor_id: z.string().min(1),
  challenge_id: z.string().min(1).optional(),
  code: z.string().regex(/^\d{6}$/),
});

export async function POST(request: Request) {
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter the six-digit authenticator code.' }, { status: 400 });
  }

  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Session expired. Sign in again.' }, { status: 401 });

  try {
    await getAdminMembership(user.id);
  } catch {
    await db.auth.signOut();
    return NextResponse.json({ error: 'This account does not have admin access.' }, { status: 403 });
  }

  // 5 attempts per 15m per user. The aal1 cookie already identifies the account, so
  // keying on user.id bounds TOTP guessing even when the attacker rotates IPs.
  // Checked before challenge/verify — this closes the sharpest finding in the audit.
  const { success: mfaOk } = await adminMfaRateLimit().limit(user.id);
  if (!mfaOk) {
    return NextResponse.json({ error: 'Too many attempts — try again in a few minutes.' }, { status: 429 });
  }

  // Always mint the challenge here, ignoring any challenge_id the client still sends.
  // A challenge created during the password step expires (~5 min) while the person finds
  // their authenticator; GoTrue then fails the verify and the only symptom was a wrong
  // "That authenticator code is invalid." — which is how this presented in production.
  const { data: challenge, error: challengeError } = await db.auth.mfa.challenge({
    factorId: parsed.data.factor_id,
  });
  if (challengeError) {
    return NextResponse.json({ error: 'Unable to start verification.' }, { status: 400 });
  }

  const { error } = await db.auth.mfa.verify({
    factorId: parsed.data.factor_id,
    challengeId: challenge.id,
    code: parsed.data.code,
  });
  if (error) {
    // Keep the generic message for a genuinely wrong code, but never hide a server-side
    // failure behind it again: anything that is not a rejected code is reported as such.
    const wrongCode = /invalid|incorrect/i.test(error.message);
    // A wrong TOTP against a known admin account is worth a row (PR2): the
    // limiter stops guessing, the audit shows it happened.
    if (wrongCode) await auditAdminSessionEvent(user.id, 'ADMIN_MFA_FAILED', request);
    if (!wrongCode) console.error('[admin/auth/mfa/verify] failed:', error);
    return NextResponse.json(
      {
        error: wrongCode
          ? 'That authenticator code is invalid.'
          : 'Two-factor verification failed. Please try again.',
      },
      { status: 400 },
    );
  }

  await auditAdminLogin(user.id, request);
  return NextResponse.json({ ok: true });
}

