// Chef-request gold — the deliberate admin-internal accent for the chef quote
// workflow (2026-08-29 decision: customer chef UI is ink/ember; admin keeps the
// founder-spec gold, tokenized here as the single source of truth).
// Text on gold is always ink — white-on-gold fails WCAG AA, same rule as ember.
// NOTE: keep the full class literals in this file — Tailwind's content glob
// scans app/**, so the arbitrary-value classes must appear verbatim here.

/** Solid gold action (Call, Send Quote). Pair with ink text. */
export const GOLD_BTN = 'bg-[#C9A227] text-ink';

/** Gold-framed panel wash (quote builder). */
export const GOLD_PANEL = 'border-[#C9A227] bg-[#FDF8EA]';

/** Deep-gold label text (passes AA on white and on the panel wash). */
export const GOLD_TEXT = 'text-[#8A6D12]';

/** Gold emphasis border (price input). */
export const GOLD_BORDER = 'border-[#C9A227]';

/** Dashed deep-gold hairline (margin note). */
export const GOLD_HAIRLINE = 'border-[#8A6D12]/40';

/** Gold focus ring for quote-builder inputs. */
export const GOLD_FOCUS = 'focus:border-[#C9A227]';
