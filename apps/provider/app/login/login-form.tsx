'use client';
import * as React from 'react';
import { Skeleton } from 'boneyard-js/react';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@urban-assist/ui';
import { safeInternalPath } from '@urban-assist/utils';

// Admin block (PR1): GoTrue bans the account, so the OTP is refused and the
// middleware sends an already-signed-in user here with ?error=suspended.
const SUSPENDED_MESSAGE =
  'This account has been suspended. Contact support if you think this is a mistake.';

/**
 * /api/auth/start already normalises and accepts both UK and India numbers, but this
 * form hardcoded 🇬🇧 +44 with maxLength=10, so the +91 branch was unreachable.
 * Kept in sync with the server regexes in that route.
 */
type Country = {
  code: 'GB' | 'IN';
  dial: string;
  name: string;
  flag: string;
  placeholder: string;
  validate: (val: string) => boolean;
};

const COUNTRIES: Country[] = [
  {
    code: 'GB',
    dial: '+44',
    name: 'UK',
    flag: '🇬🇧',
    placeholder: '7123 456789',
    validate: (v) => /^7\d{9}$/.test(v),
  },
  {
    code: 'IN',
    dial: '+91',
    name: 'India',
    flag: '🇮🇳',
    placeholder: '98765 43210',
    validate: (v) => /^[6-9]\d{9}$/.test(v),
  },
];

const RESEND_SECONDS = 30;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();

  const [phase, setPhase] = React.useState<'phone' | 'otp'>('phone');
  const [country, setCountry] = React.useState<Country>(COUNTRIES[0]);
  const [local, setLocal] = React.useState('');
  const [e164, setE164] = React.useState('');
  const [otp, setOtp] = React.useState('');
  const [err, setErr] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);

  // The layout guard redirects here with ?error=wrong_app and ?redirect=…; both were
  // previously sent and silently ignored. Only same-origin paths are honoured.
  const redirectTo = safeInternalPath(params.get('redirect'));
  const entryError = params.get('error');

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const valid = country.validate(local);

  async function sendCode(e?: React.FormEvent, isResend = false) {
    if (e) e.preventDefault();
    if (!valid) return;
    setErr(null);
    setNotice(null);
    if (entryError === 'wrong_app') {
      router.replace(redirectTo !== '/' ? `/login?redirect=${encodeURIComponent(redirectTo)}` : '/login');
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: `${country.dial}${local}` }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          res.status === 429
            ? 'Too many attempts. Wait a minute and try again.'
            : j.error === 'suspended'
              ? SUSPENDED_MESSAGE
              : j.error ?? 'Could not send code',
        );
      }
      setE164(j.phone ?? `${country.dial}${local}`);
      setPhase('otp');
      setCooldown(RESEND_SECONDS);
      if (isResend) setNotice('New code sent.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setErr(null);
    setNotice(null);
    setBusy(true);
    try {
      const sb = supabase();
      const { data: verified, error } = await sb.auth.verifyOtp({
        phone: e164,
        token: otp,
        type: 'sms',
      });
      if (error) throw error;
      // verifyOtp already returns the session user — a second /auth/v1/user
      // round-trip here could stall this handler on "Verifying…" forever.
      const user = verified.user;
      if (!user) throw new Error('Sign-in failed — try again.');

      const { data: profile, error: profileError } = await sb
        .from('profiles')
        .select('role, registration_completed')
        .eq('id', user.id)
        .maybeSingle();

      // A failed lookup is not a missing profile — don't misroute an existing
      // provider into onboarding; the app layout re-checks registration anyway.
      if (profileError) {
        router.replace(redirectTo);
        return;
      }
      // A customer account that authenticated here must not be walked into
      // onboarding — registration would then flip its role server-side. Sign out
      // via the wrong-app route, which lands back here with the banner showing.
      if (profile?.role && profile.role !== 'provider') {
        const safeRedirect = safeInternalPath(redirectTo, '/');
        await fetch('/api/auth/wrong-app', {
          method: 'POST',
          redirect: 'manual',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ redirect: safeRedirect }),
        }).catch(() => {});
        await sb.auth.signOut({ scope: 'local' }).catch(() => {});
        setPhase('phone');
        setOtp('');
        router.replace(
          `/login?error=wrong_app&redirect=${encodeURIComponent(safeRedirect)}`,
        );
        router.refresh();
        return;
      }
      router.replace(profile?.registration_completed ? redirectTo : '/register');
    } catch (e: any) {
      // GoTrue's ban check is at token issue, so a blocked provider can be sent
      // a code and only refused here — show the suspension, not "User is banned".
      setErr(e?.code === 'user_banned' ? SUSPENDED_MESSAGE : e.message ?? 'Invalid code');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {entryError === 'wrong_app' && (
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs font-semibold text-danger">
          You&apos;re signed in with a customer account. Use the customer app, or sign in with your
          provider number.
        </div>
      )}
      {entryError === 'suspended' && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs font-semibold text-danger"
        >
          {SUSPENDED_MESSAGE}
        </div>
      )}
      {/* Never `loading={busy}`: sending the code is an action state, and replacing the
          form with a skeleton made it vanish mid-submit. The buttons carry the state. */}
      <Skeleton name="provider-login-form" loading={false}>
        <div className="rounded-xl border border-hairline bg-white p-5 shadow-card space-y-4">
          {phase === 'phone' ? (
            <form onSubmit={sendCode} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="phone" className="text-xs font-medium text-muted">
                  Mobile number
                </label>
                <div className="tap flex items-stretch overflow-hidden rounded-xl border border-input-border bg-white focus-within:border-ink">
                  <label className="sr-only" htmlFor="country">
                    Country
                  </label>
                  <select
                    id="country"
                    value={country.code}
                    onChange={(e) => {
                      setCountry(COUNTRIES.find((c) => c.code === e.target.value)!);
                      setLocal('');
                    }}
                    className="select-none border-r border-input-border bg-bg px-3 text-sm font-medium text-ink focus:outline-none"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.dial}
                      </option>
                    ))}
                  </select>
                  <input
                    id="phone"
                    autoFocus
                    required
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder={country.placeholder}
                    maxLength={10}
                    className="w-full bg-white px-3.5 py-2.5 text-sm text-charcoal placeholder:text-muted focus:outline-none"
                    value={local}
                    onChange={(e) => setLocal(e.target.value.replace(/\D/g, '').replace(/^0+/, ''))}
                  />
                </div>
                <p className="text-xs text-muted">We&apos;ll text you a 6-digit code to sign in.</p>
              </div>
              {err && <p className="text-xs text-danger font-semibold">{err}</p>}
              <Button
                type="submit"
                size="lg"
                disabled={busy || !valid}
                className="w-full font-bold"
              >
                {busy ? 'Sending…' : 'Send code'}
              </Button>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="otp" className="text-xs font-medium text-muted">
                  6-digit code
                </label>
                <input
                  id="otp"
                  autoFocus
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="tap w-full rounded-xl border border-input-border bg-white px-3.5 py-2.5 text-center text-lg tracking-[0.4em] text-charcoal placeholder:text-muted focus:border-ink focus:outline-none"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                />
                <p className="text-xs text-muted">Sent to {e164}</p>
              </div>
              {err && <p className="text-xs text-danger font-semibold">{err}</p>}
              {notice && <p className="text-xs text-success-deep font-semibold">{notice}</p>}
              <Button
                type="submit"
                size="lg"
                disabled={busy || otp.length < 6}
                className="w-full font-bold"
              >
                {busy ? 'Verifying…' : 'Verify and continue'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy || cooldown > 0}
                onClick={() => sendCode(undefined, true)}
                className="w-full font-medium text-ink hover:text-accent disabled:text-muted"
              >
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setPhase('phone');
                  setOtp('');
                  setErr(null);
                  setNotice(null);
                }}
                className="w-full font-medium text-muted hover:text-ink"
              >
                Use a different number
              </Button>
            </form>
          )}
        </div>
      </Skeleton>
    </div>
  );
}
