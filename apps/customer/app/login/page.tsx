import { Suspense } from 'react';
import Image from 'next/image';
import { LoginForm } from './login-form';
import { Logo, FormSkeleton } from '@urban-assist/ui';

// Bones skins are consumed only by the login tree. The registry carries
// "use client", so importing it here (not in the root layout) keeps its
// ~432KB package + JSON out of every other route's client chunk.
import '../../bones/registry';

export const metadata = { title: 'Sign in', robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden items-center justify-center lg:flex relative overflow-hidden bg-bg">
        <Image
          src="/login-bg.webp"
          alt="Urban Assist Professionals"
          fill
          sizes="50vw"
          className="object-contain p-12"
        />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12 pb-28 lg:pb-12">
        <div className="mb-8">
          <div className="flex items-center gap-2.5">
            <Logo className="h-[34px] w-[34px]" alt="" />
            <span className="font-extrabold text-ink">Urban Assist</span>
          </div>
          <p className="font-mono-utility text-caption font-semibold uppercase tracking-[0.14em] text-accent-deep">
            Home services
          </p>
          <h1 className="mt-2 text-title font-extrabold tracking-tight text-ink">
            Sign in or create your account
          </h1>
          <p className="mt-2 text-sm text-muted">
            Enter your mobile number and we&apos;ll text you a code. New to Urban Assist? Your account
            is created on first sign-in.
          </p>
        </div>
        <Suspense fallback={<FormSkeleton fields={2} />}>
          <LoginForm />
        </Suspense>
        <p className="mt-8 text-center text-xs text-muted">
          By continuing you agree to the{' '}
          <a className="underline" href="/terms">
            terms
          </a>{' '}
          and{' '}
          <a className="underline" href="/privacy">
            privacy policy
          </a>
          .
        </p>
      </main>
    </div>
  );
}
