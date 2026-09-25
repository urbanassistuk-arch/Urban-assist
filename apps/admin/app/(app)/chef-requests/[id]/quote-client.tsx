'use client';

// Client islands for the quote builder: a live margin preview (the server
// only knows the margin after a save) and a two-step Cancel so a final
// state is never one stray click away. Both render inside the server form,
// so field names and bound formActions submit exactly as before.
import { useState } from 'react';
import { pence } from '@urban-assist/lib';
import { marginPreview } from '@/lib/chef-margin';

export function QuoteMoneyFields({
  defaultQuoted,
  defaultPayout,
  labelClass,
  inputClass,
  quotedInputClass,
  hintClass,
}: {
  defaultQuoted: string;
  defaultPayout: string;
  labelClass: string;
  inputClass: string;
  quotedInputClass: string;
  hintClass: string;
}) {
  const [quoted, setQuoted] = useState(defaultQuoted);
  const [payout, setPayout] = useState(defaultPayout);
  const m = marginPreview(quoted, payout);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="req-quote" className={labelClass}>Quoted price (£)</label>
          <input
            id="req-quote"
            name="quoted_pounds"
            type="number"
            min={1}
            step="0.01"
            inputMode="decimal"
            value={quoted}
            onChange={(e) => setQuoted(e.target.value)}
            placeholder="e.g. 450"
            className={quotedInputClass}
          />
        </div>
        <div>
          <label htmlFor="req-payout" className={labelClass}>Chef payout (£)</label>
          <input
            id="req-payout"
            name="payout_pounds"
            type="number"
            min={1}
            step="0.01"
            inputMode="decimal"
            value={payout}
            onChange={(e) => setPayout(e.target.value)}
            aria-invalid={m.kind === 'negative' || undefined}
            aria-describedby="req-margin"
            placeholder="e.g. 320"
            className={inputClass}
          />
        </div>
      </div>

      {/* Internal-only margin — never in any customer-facing query;
          chef_payout_pence/admin_notes are column-revoked from authenticated. */}
      <p
        id="req-margin"
        aria-live="polite"
        className={`${hintClass} ${m.kind === 'negative' ? 'border-danger/50 text-danger' : 'text-ink'}`}
      >
        {m.kind === 'incomplete' ? (
          'Enter both prices to see the margin. Internal only — never shown to the customer.'
        ) : (
          <>
            Chef payout {pence(m.payoutPence)} → <strong>Platform margin {pence(m.marginPence)} (~{m.percent}%)</strong>
            {m.kind === 'negative' && ' — payout is above the quoted price; this will not save.'}
          </>
        )}
      </p>
    </>
  );
}

export function CancelRequestButton({ formAction }: { formAction: (formData: FormData) => void | Promise<void> }) {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className="tap text-[12px] font-medium text-danger underline">
        Cancel request
      </button>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <button type="submit" formAction={formAction} autoFocus className="tap text-[12px] font-extrabold text-danger underline">
        Yes, cancel request
      </button>
      <button type="button" onClick={() => setArmed(false)} className="tap text-[12px] font-medium text-muted underline">
        Keep
      </button>
    </span>
  );
}
