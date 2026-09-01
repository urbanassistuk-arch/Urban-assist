// Provider registration wall — collects sole-trader details after first sign-in.
// Lives outside the (app) route group so the dashboard layout guard can
// redirect here without looping.
import { redirect } from 'next/navigation';
import { createServiceRole, getSupabaseServer } from '@urban-assist/db/server';
import { RegisterForm } from './register-form';
import { stepLabel, ONBOARDING_STEPS } from '../../lib/provider-data';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Complete registration — Urban Assist' };

export default async function RegisterPage() {
  const db = await getSupabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  // Service role: this prefills the provider's own email, which left the
  // authenticated column grant in #98. Session validated above, query pinned
  // to user.id.
  const { data: profile } = await createServiceRole()
    .from('profiles')
    .select('role, registration_completed, full_name, email')
    .eq('id', user.id)
    .single();
  // Server-side mirror of the /api/register gate: only profiles already holding
  // the provider role may sit on this page. Anything else goes through sign-out.
  if (!profile || profile.role !== 'provider') redirect('/api/auth/wrong-app');
  if (profile.registration_completed) redirect('/');

  return (
    <div className="min-h-dvh bg-bg">
      <div className="mx-auto max-w-lg px-5 py-10">
        <header className="mb-6">
          <p className="font-mono-utility text-xs font-semibold uppercase tracking-wider text-muted">
            {stepLabel(ONBOARDING_STEPS.register, 'Your details')}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink">
            Complete your registration
          </h1>
          <p className="mt-2 text-sm text-muted">
            Tell us about you and your business. You&apos;ll upload your ID and
            insurance documents in the next step.
          </p>
        </header>
        <RegisterForm
          initialName={profile?.full_name ?? ''}
          initialEmail={profile?.email ?? ''}
        />
      </div>
    </div>
  );
}
