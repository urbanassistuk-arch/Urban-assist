// Triage badges — the ops agent's first read on a chef request. Presentational
// only: the caller derives the array with toBadges() (which owns every
// threshold) and passes it in, so this file stays free of domain imports and
// works as a Server Component in both the queue row and the detail card.
//
// Additive by rule: badges sit BESIDE the raw dietary and notes text and never
// replace, hide, collapse or re-order it.
import type { TriageBadge } from '@urban-assist/domain/chef';
import { StatusChip, type StatusTone } from '@/components/bento';

const TONE: Record<TriageBadge['tone'], StatusTone> = {
  danger: 'danger',
  accent: 'accent',
  success: 'success',
  pending: 'pending',
};

export function TriageBadges({ badges }: { badges: TriageBadge[] }) {
  if (badges.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {badges.map((b) => (
        <StatusChip key={b.id} tone={TONE[b.tone]}>
          {b.label}
        </StatusChip>
      ))}
    </span>
  );
}
