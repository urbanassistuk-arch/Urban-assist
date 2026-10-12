import { ResetPasswordForm } from './reset-password-form';

export const metadata = { title: 'Set your password' };

// Landing page for the one-time links /api/staff issues (invite + reset,
// PR14). Public in proxy.ts: the visitor has no session until the link's
// code is exchanged on this page.
export default function ResetPasswordPage() {
  return (
    <main className="grid min-h-[70vh] place-items-center px-6 py-16">
      <div className="w-full max-w-sm">
        <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
          Urban Assist admin
        </p>
        <h1 className="mt-3 text-title font-extrabold tracking-tight text-ink">Set your password</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Choose a password of at least 12 characters. You will then sign in and enrol your authenticator.
        </p>
        <ResetPasswordForm />
      </div>
    </main>
  );
}
