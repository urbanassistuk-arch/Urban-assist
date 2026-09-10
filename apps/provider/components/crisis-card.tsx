import { Card } from '@urban-assist/ui';

/**
 * Inline crisis resources card. Rendered after crisis-language detection in
 * chat/support flows, and always visible at the bottom of the help page.
 * Server-safe: no browser APIs, no client hooks.
 */
export function CrisisCard({ className }: { className?: string } = {}) {
  return (
    <Card role="status" aria-live="polite" className={className}>
      <p className="text-sm text-ink">
        If you are in immediate danger, call <a className="font-bold underline" href="tel:999">999</a>.
      </p>
      <p className="mt-2 text-sm text-ink">
        Samaritans <a className="font-bold underline" href="tel:116123">116 123</a>{' '}
        <span className="text-muted">(free, 24/7)</span>
      </p>
      <p className="mt-2 text-sm text-ink">
        For health advice call NHS <a className="font-bold underline" href="tel:111">111</a>
      </p>
    </Card>
  );
}
