'use client';
import * as React from 'react';
import { Skeleton } from 'boneyard-js/react';
import { Button, Field, Input, Card } from '@urban-assist/ui';
import { getSupabaseBrowser as supabase } from '@urban-assist/db/browser';
import { normaliseMobile, providerAppUrl, safeInternalPath } from '@urban-assist/utils';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  PROFESSIONAL_ACCOUNT_MESSAGE,
  SUSPENDED_ACCOUNT_MESSAGE,
  getCustomerSignInError,
} from '../../lib/auth-login';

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
    validate: (val: string) => /^7\d{9}$/.test(val),
  },
  {
    code: 'IN',
    dial: '+91',
    name: 'India',
    flag: '🇮🇳',
    placeholder: '98765 43210',
    validate: (val: string) => /^[6-9]\d{9}$/.test(val),
  },
];

const PROVIDER_APP_URL = providerAppUrl();

export function LoginForm() {
  const [phase, setPhase] = React.useState<'enter' | 'otp'>('enter');

  // Phone components
  const [selectedCountry, setSelectedCountry] = React.useState<Country>(COUNTRIES[0]); // UK-first product
  const [phoneVal, setPhoneVal] = React.useState('');
  const [showReferralCode, setShowReferralCode] = React.useState(false);
  const [referralCode, setReferralCode] = React.useState('');
  const [otp, setOtp] = React.useState('');

  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(0);
  const router = useRouter();
  const searchParams = useSearchParams();

  // Only same-origin paths are honoured — the param is attacker-controllable.
  const redirectTo = safeInternalPath(searchParams.get('redirect'));
  const wrongApp = searchParams.get('error') === 'wrong_app';
  // Middleware lands a banned user here (PR1); the field shows why up front.
  const suspended = searchParams.get('error') === 'suspended';

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const cleanNationalNumber = (num: string) => {
    const raw = num.replace(/\D/g, '');
    return raw.startsWith('0') ? raw.slice(1) : raw;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhoneVal(cleanNationalNumber(e.target.value));
  };

  // Must match what /api/auth/start sent the OTP to, or verification fails.
  const getFullE164 = () => {
    const raw = `${selectedCountry.dial}${phoneVal}`;
    return normaliseMobile(raw) ?? raw;
  };

  async function handleSendOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);

    if (!selectedCountry.validate(phoneVal)) {
      setError(`Enter a valid mobile number for ${selectedCountry.name}.`);
      return;
    }

    if (wrongApp) router.replace('/login');

    setLoading(true);
    try {
      const e164 = getFullE164();
      const res = await fetch('/api/auth/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'phone',
          value: e164,
          referralCode: referralCode.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const reason = typeof body.error === 'string' ? body.error : '';
        setError(getCustomerSignInError(reason, res.status));
        if (reason === 'wrong_app') {
          setPhase('enter');
          setOtp('');
        }
        return;
      }
      setPhase('otp');
      setCooldown(30);
    } catch (err: unknown) {
      setError(getCustomerSignInError(err instanceof Error ? err.message : err));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const sb = supabase();
      const e164 = getFullE164();
      const { error } = await sb.auth.verifyOtp({
        phone: e164,
        token: otp,
        type: 'sms',
      });
      if (error) throw error;

      router.replace(redirectTo);
    } catch (err: unknown) {
      setError(getCustomerSignInError(err instanceof Error ? err.message : err));
    } finally {
      setLoading(false);
    }
  }



  // The wrong-app banner and the inline error say the same thing when the
  // server rejects a professional's number — show it once, in the field.
  const phoneError =
    error ?? (wrongApp ? PROFESSIONAL_ACCOUNT_MESSAGE : suspended ? SUSPENDED_ACCOUNT_MESSAGE : null);

  return (
    <div className="space-y-6">
      {/* Never `loading={loading}`: sending the code is an action state. Swapping the
          form for a skeleton made the card vanish and the page jump mid-submit; the
          buttons already say "Sending…" / "Verifying…". */}
      <Skeleton name="customer-login-form" loading={false}>
        <Card className="space-y-4 shadow-card border border-hairline bg-white p-5 rounded-xl">
          {phase === 'enter' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <Field label="Mobile phone number" htmlFor="login-phone" error={phoneError ?? undefined}>
                {/* Own id so Field's auto-wiring does not reuse `login-phone` on this wrapper. */}
                <div id="login-phone-group" className="flex gap-2">
                  <select
                    aria-label="Country code"
                    value={selectedCountry.code}
                    onChange={(e) => {
                      const found = COUNTRIES.find((c) => c.code === e.target.value);
                      if (found) setSelectedCountry(found);
                    }}
                    className="rounded-xl border border-hairline bg-white px-3 py-2 text-base focus:outline-none focus:ring-1 focus:ring-accent font-semibold lg:text-sm"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.dial}
                      </option>
                    ))}
                  </select>
                  <Input
                    id="login-phone"
                    name="phone"
                    autoFocus
                    required
                    type="tel"
                    autoComplete="tel-national"
                    aria-invalid={phoneError ? true : undefined}
                    aria-describedby={phoneError ? 'login-phone-error' : undefined}
                    placeholder={selectedCountry.placeholder}
                    value={phoneVal}
                    onChange={handlePhoneChange}
                    className="flex-1"
                  />
                </div>
              </Field>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowReferralCode((shown) => !shown)}
                  className="tap -m-2 inline-flex items-center p-2 text-xs font-semibold text-accent-deep hover:underline"
                  aria-expanded={showReferralCode}
                >
                  Have a referral code?
                </button>
                {showReferralCode && (
                  <Field label="Referral code" hint="Optional">
                    <Input
                      name="referral_code"
                      maxLength={32}
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value)}
                      autoComplete="off"
                    />
                  </Field>
                )}
              </div>

              <Button size="block" type="submit" disabled={loading || !selectedCountry.validate(phoneVal)}>
                {loading ? 'Sending…' : 'Send code'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <Field
                label="Enter code"
                htmlFor="login-otp"
                hint={`Sent to ${selectedCountry.dial} ${phoneVal}.`}
                error={error ?? undefined}
              >
                <Input
                  id="login-otp"
                  name="otp"
                  autoFocus
                  required
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  className="text-center tracking-widest font-bold text-lg"
                />
              </Field>

              <Button size="block" type="submit" disabled={loading || otp.length < 6}>
                {loading ? 'Verifying…' : 'Verify and continue'}
              </Button>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setPhase('enter');
                    setOtp('');
                    setError(null);
                  }}
                  className="tap -ml-2 inline-flex items-center px-2 text-xs text-muted hover:text-ink font-medium"
                >
                  Use a different number
                </button>
                <button
                  type="button"
                  onClick={() => handleSendOtp()}
                  disabled={loading || cooldown > 0}
                  className="tap -mr-2 inline-flex items-center px-2 text-xs font-semibold text-accent-deep hover:underline disabled:opacity-50"
                >
                  {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </Card>
      </Skeleton>

      <div className="text-center text-xs text-muted">
        Are you a professional?{' '}
        <a href={`${PROVIDER_APP_URL}/register`} className="inline-flex min-h-11 items-center px-1 text-accent-deep font-bold hover:underline">
          Apply here
        </a>
      </div>


    </div>
  );
}
