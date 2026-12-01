import { LoginForm } from './login-form';
import { Suspense } from 'react';
import { Logo, FormSkeleton } from '@urban-assist/ui';
import { SUPPORT_EMAIL } from '@urban-assist/utils';

export const metadata = { title: 'Provider sign in — Urban Assist Pro' };

export default function Page() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden items-center justify-center lg:flex relative overflow-hidden bg-bg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/login-bg.webp"
          alt="Urban Assist Professionals"
          className="absolute inset-0 w-full h-full object-contain p-12"
        />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-12 pb-28 lg:pb-12">
        <div className="mb-8">
          <div className="flex items-center gap-2">
            <Logo className="h-7 w-7" />
            <span className="font-display font-bold text-ink">Urban Assist</span>
            <span className="rounded-md bg-accent/10 px-1.5 py-0.5 font-mono-utility text-caption uppercase tracking-[0.14em] text-accent-deep-hover">
              Pro
            </span>
          </div>
          <h1 className="mt-6 font-display text-2xl font-bold text-ink">Welcome back</h1>
          <p className="mt-2 text-sm text-muted">Sign in to manage your jobs and earnings.</p>
        </div>
        <Suspense fallback={<FormSkeleton fields={2} />}>
          <LoginForm />
        </Suspense>
        <p className="mt-6 text-center text-xs text-muted">
          Trouble signing in? Email{' '}
          {/* Inline prose link: py widens the tap target toward the 24px
              minimum while -my keeps the paragraph rhythm untouched. */}
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-block py-1 -my-1 underline hover:text-ink"
          >
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </main>
    </div>
  );
}
