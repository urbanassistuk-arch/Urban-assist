'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { Button, Input } from '@urban-assist/ui';

// The browser client (PKCE) exchanges the ?code= from the recovery link on
// load, which yields an aal1 session for the link's user. We set the password
// with it, sign out, and send them to /login to start the normal aal2 flow.
export function ResetPasswordForm() {
  const router = useRouter();
  const [ready, setReady] = React.useState<'checking' | 'ready' | 'invalid'>('checking');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const sb = supabase();
    let cancelled = false;
    // Give the client a tick to exchange the code before we look.
    const timer = setTimeout(async () => {
      const { data } = await sb.auth.getSession();
      if (!cancelled) setReady(data.session ? 'ready' : 'invalid');
    }, 300);
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        setReady('ready');
      }
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub.subscription.unsubscribe();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 12) return setError('Use at least 12 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      const sb = supabase();
      const { error: updErr } = await sb.auth.updateUser({ password });
      if (updErr) throw updErr;
      await sb.auth.signOut();
      router.replace('/login?reset=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set the password.');
      setBusy(false);
    }
  }

  if (ready === 'checking') return <p className="mt-6 text-sm text-muted">Checking your link…</p>;
  if (ready === 'invalid') {
    return (
      <p role="alert" className="mt-6 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm font-semibold text-danger">
        This link is invalid or has expired. Ask a super admin for a new one.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3">
      <label className="block text-xs font-bold text-ink" htmlFor="new-password">New password</label>
      <Input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(e) => setPassword(e.target.value)} />
      <label className="block text-xs font-bold text-ink" htmlFor="confirm-password">Confirm password</label>
      <Input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && (
        <p role="alert" className="text-xs font-semibold text-danger">{error}</p>
      )}
      <Button type="submit" className="w-full font-semibold" disabled={busy}>
        {busy ? 'Saving…' : 'Set password and continue'}
      </Button>
    </form>
  );
}
