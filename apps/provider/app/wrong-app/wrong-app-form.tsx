'use client';

import * as React from 'react';
import { Button } from '@urban-assist/ui';

export function WrongAppForm({
  redirectTo,
  description,
}: {
  redirectTo: string;
  description: string;
}) {
  const formRef = React.useRef<HTMLFormElement>(null);
  const submitted = React.useRef(false);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    formRef.current?.submit();
  }, []);

  return (
    <main className="min-h-dvh bg-bg flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md rounded-xl border border-hairline bg-white p-6 shadow-card space-y-4">
        <h1 className="font-display text-xl font-bold text-ink">Switching account</h1>
        <p className="text-sm text-muted">{description}</p>
        <form
          ref={formRef}
          method="POST"
          action="/api/auth/wrong-app"
          onSubmit={() => setSubmitting(true)}
        >
          {redirectTo ? <input type="hidden" name="redirect" value={redirectTo} /> : null}
          <Button type="submit" disabled={submitting} className="w-full">
            Continue to sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
