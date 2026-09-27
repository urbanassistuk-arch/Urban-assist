'use client';

// Client islands for the quote builder: a live margin preview (the server
// only knows the margin after a save) and a two-step Cancel so a final
// state is never one stray click away. Both render inside the server form,
// so field names and bound formActions submit exactly as before.
import { useState } from 'react';
import { Check, Copy, ExternalLink, PhoneCall, UserCheck } from 'lucide-react';
import { pence } from '@urban-assist/lib';
import { marginPreview } from '@/lib/chef-margin';

export type ProviderOption = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  kyc_status: string | null;
  is_online: boolean;
};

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

// Implicit submission (Enter in a text field) clicks the form's FIRST submit
// button in DOM order. Without this, that was "Send Quote", so Enter in the
// price field quoted the booking and emailed the customer. Rendered first in
// the form, visually hidden but not display:none (a display:none button is
// not a default button in every engine), out of the tab order.
export function DefaultSaveSubmit() {
  return (
    <button
      type="submit"
      tabIndex={-1}
      aria-hidden
      className="sr-only"
      onClick={(e) => setFormIntent(e.currentTarget.form, 'save')}
    >
      Save
    </button>
  );
}

export function setFormIntent(form: HTMLFormElement | null, intent: string) {
  if (!form) return;
  let intentInput = form.querySelector<HTMLInputElement>('input[name="intent"]');
  if (!intentInput) {
    intentInput = document.createElement('input');
    intentInput.type = 'hidden';
    intentInput.name = 'intent';
    form.appendChild(intentInput);
  }
  intentInput.value = intent;
}

// Submits through the parent <form action>; setFormIntent carries the intent
// because React 19 drops the submitter's value (see QuoteFormActions).
export function CancelRequestButton() {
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
      <button
        type="submit"
        name="intent"
        value="cancel"
        onClick={(e) => setFormIntent(e.currentTarget.form, 'cancel')}
        autoFocus
        className="tap text-[12px] font-extrabold text-danger underline"
      >
        Yes, cancel request
      </button>
      <button type="button" onClick={() => setArmed(false)} className="tap text-[12px] font-medium text-muted underline">
        Keep
      </button>
    </span>
  );
}

export function ProviderChefSelect({
  providers,
  defaultValue,
  labelClass,
  inputClass,
}: {
  providers: ProviderOption[];
  defaultValue: string;
  labelClass: string;
  inputClass: string;
}) {
  const [chefValue, setChefValue] = useState(defaultValue);

  const initialMatched = providers.find(
    (p) =>
      p.full_name &&
      defaultValue &&
      (p.full_name.toLowerCase() === defaultValue.toLowerCase() ||
        defaultValue.toLowerCase().includes(p.full_name.toLowerCase()))
  );

  const [selectedProviderId, setSelectedProviderId] = useState<string>(initialMatched?.id ?? '');

  const activeProvider = providers.find((p) => p.id === selectedProviderId);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === '__custom__') {
      setSelectedProviderId('');
      return;
    }
    setSelectedProviderId(val);
    if (!val) {
      setChefValue('');
    } else {
      const match = providers.find((p) => p.id === val);
      if (match?.full_name) {
        setChefValue(match.full_name);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setChefValue(val);
    const match = providers.find(
      (p) => p.full_name && p.full_name.toLowerCase() === val.trim().toLowerCase()
    );
    setSelectedProviderId(match ? match.id : '');
  };

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor="req-chef" className={labelClass}>
          Assigned chef / provider
        </label>
        {providers.length > 0 && (
          <span className="text-[11px] font-semibold text-muted">
            {providers.length} registered provider{providers.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {providers.length > 0 && (
        <div className="mb-2">
          <select
            id="provider-picker"
            aria-label="Select registered provider"
            value={selectedProviderId}
            onChange={handleSelectChange}
            className={`${inputClass} bg-white text-xs font-medium text-ink`}
          >
            <option value="">-- Choose registered provider --</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name ?? 'Unnamed'} {p.kyc_status ? `[KYC: ${p.kyc_status.toUpperCase()}]` : ''} {p.is_online ? '· Online' : ''} {p.email ? `(${p.email})` : ''}
              </option>
            ))}
            <option value="__custom__">✏️ Custom / External Chef (type custom name)</option>
          </select>
        </div>
      )}

      <input
        id="req-chef"
        name="assigned_chef"
        maxLength={120}
        value={chefValue}
        onChange={handleInputChange}
        placeholder="e.g. 'Chef Rahul' or 'Aniket Karmakar'"
        className={inputClass}
      />

      {activeProvider && (
        <div className="mt-2.5 rounded-xl border border-hairline bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  activeProvider.is_online ? 'bg-success-deep' : 'bg-muted/40'
                }`}
                title={activeProvider.is_online ? 'Online' : 'Offline'}
              />
              <UserCheck className="h-3.5 w-3.5 text-accent-deep" aria-hidden />
              {activeProvider.full_name}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeProvider.kyc_status === 'approved'
                  ? 'bg-success-deep/10 text-success-deep'
                  : 'bg-muted/10 text-muted'
              }`}
            >
              KYC: {activeProvider.kyc_status ?? 'pending'}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
            {activeProvider.phone ? (
              <a
                href={`tel:${activeProvider.phone}`}
                className="flex items-center gap-1 font-semibold text-success-deep hover:underline"
              >
                <PhoneCall className="h-3 w-3" aria-hidden />
                Call provider ({activeProvider.phone})
              </a>
            ) : (
              <span>No phone on file</span>
            )}
            {activeProvider.email && (
              <a
                href={`mailto:${activeProvider.email}`}
                className="text-muted hover:text-ink underline"
              >
                {activeProvider.email}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function QuoteFormActions({
  status,
  goldBtnClass,
}: {
  status: string;
  goldBtnClass: string;
}) {
  if (status === 'cancelled') {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-danger/30 bg-white p-3 text-xs text-danger shadow-card">
          <p className="font-bold">Request is currently Cancelled</p>
          <p className="mt-0.5 text-muted">
            Workflow buttons are paused. Reopen this request to resume quoting, assigning a chef, and confirming.
          </p>
        </div>
        <button
          type="submit"
          name="intent"
          value="reopen"
          onClick={(e) => setFormIntent(e.currentTarget.form, 'reopen')}
          className={`tap w-full rounded-xl px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.99] ${goldBtnClass}`}
        >
          Reopen Request → REQUESTED
        </button>
        <div className="flex items-center justify-between">
          <button
            type="submit"
            name="intent"
            value="save"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'save')}
            className="tap text-[12px] font-bold text-ink underline"
          >
            Save notes without status change
          </button>
        </div>
      </div>
    );
  }

  if (status === 'completed') {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-success-deep/30 bg-white p-3 text-xs text-success-deep shadow-card">
          <p className="font-bold">Booking Completed</p>
          <p className="mt-0.5 text-muted">
            This chef booking has been fulfilled. You can still update internal admin notes.
          </p>
        </div>
        <div className="flex items-center justify-between">
          <button
            type="submit"
            name="intent"
            value="save"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'save')}
            className="tap text-[12px] font-bold text-ink underline"
          >
            Save notes
          </button>
        </div>
      </div>
    );
  }

  if (status === 'confirmed') {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-ink/20 bg-white p-3 text-xs text-muted shadow-card">
          <p className="font-bold text-ink">Booking Confirmed</p>
          <p className="mt-0.5">
            Customer and chef are confirmed. Once the event is concluded, mark it completed. You can also send a revised quote if needed.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="submit"
            name="intent"
            value="complete"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'complete')}
            className="tap flex-1 rounded-xl bg-ink px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-[0.99] hover:bg-ink/90"
          >
            Mark COMPLETED
          </button>
          <button
            type="submit"
            name="intent"
            value="requote"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'requote')}
            className={`tap flex-1 rounded-xl px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.99] ${goldBtnClass}`}
          >
            Send Revised Quote → QUOTED
          </button>
        </div>
        <div className="flex items-center justify-between">
          <button
            type="submit"
            name="intent"
            value="save"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'save')}
            className="tap text-[12px] font-bold text-ink underline"
          >
            Save without status change
          </button>
          <CancelRequestButton />
        </div>
      </div>
    );
  }

  // status === 'requested' | 'quoted'
  return (
    <>
      <div className="flex gap-2">
        <button
          type="submit"
          name="intent"
          value="send_quote"
          onClick={(e) => setFormIntent(e.currentTarget.form, 'send_quote')}
          className={`tap flex-1 rounded-xl px-4 py-2.5 text-sm font-extrabold transition active:scale-[0.99] ${goldBtnClass}`}
        >
          {status === 'quoted' ? 'Update Quote → QUOTED' : 'Send Quote → QUOTED'}
        </button>
        <button
          type="submit"
          name="intent"
          value="confirm"
          onClick={(e) => setFormIntent(e.currentTarget.form, 'confirm')}
          className="tap flex-1 rounded-xl border-2 border-ink bg-white px-4 py-2.5 text-sm font-extrabold text-ink transition active:scale-[0.99]"
        >
          Mark CONFIRMED
        </button>
      </div>
      <div className="flex items-center justify-between">
        <button
          type="submit"
          name="intent"
          value="save"
          onClick={(e) => setFormIntent(e.currentTarget.form, 'save')}
          className="tap text-[12px] font-bold text-ink underline"
        >
          Save without status change
        </button>
        <span className="flex gap-3">
          <button
            type="submit"
            name="intent"
            value="complete"
            onClick={(e) => setFormIntent(e.currentTarget.form, 'complete')}
            className="tap text-[12px] font-medium text-muted underline"
          >
            Mark completed
          </button>
          <CancelRequestButton />
        </span>
      </div>
    </>
  );
}

export function CustomerPortalQuoteLink({
  customerUrl,
  status,
  quotedPence,
}: {
  customerUrl: string;
  status: string;
  quotedPence: number | null;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(customerUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="mb-4 rounded-xl border border-hairline bg-white p-3.5 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-success-deep" />
          <span className="text-xs font-bold text-ink">
            {status === 'confirmed' ? 'Booking Confirmed in Portal' : 'Quote Published in Customer Portal'}
          </span>
          {quotedPence != null && (
            <span className="rounded bg-sand/80 px-1.5 py-0.5 text-[11px] font-bold text-ink">
              £{(quotedPence / 100).toFixed(2)}
            </span>
          )}
        </div>
        <a
          href={customerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs font-bold text-ink hover:underline"
        >
          Open customer view <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-sand/30 px-3 py-2 text-xs">
        <code className="truncate text-muted">{customerUrl}</code>
        <button
          type="button"
          onClick={handleCopy}
          className="flex shrink-0 items-center gap-1 rounded bg-white px-2 py-1 font-semibold text-ink shadow-xs border border-hairline hover:bg-sand/20"
        >
          {copied ? <Check className="h-3 w-3 text-success-deep" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied!' : 'Copy link'}</span>
        </button>
      </div>
    </div>
  );
}
