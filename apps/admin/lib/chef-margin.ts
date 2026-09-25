// Live margin preview for the chef quote builder. Mirrors the server's
// parsePounds bounds (> 0, <= 100000) so the preview never disagrees with
// what the action will accept.
function toPence(raw: string): number | null {
  if (raw.trim() === '') return null;
  const pounds = Number(raw);
  if (!Number.isFinite(pounds) || pounds <= 0 || pounds > 100000) return null;
  return Math.round(pounds * 100);
}

export type MarginPreview =
  | { kind: 'incomplete' }
  | { kind: 'ok' | 'negative'; payoutPence: number; marginPence: number; percent: number };

export function marginPreview(quotedRaw: string, payoutRaw: string): MarginPreview {
  const quoted = toPence(quotedRaw);
  const payout = toPence(payoutRaw);
  if (quoted == null || payout == null) return { kind: 'incomplete' };
  const marginPence = quoted - payout;
  return {
    kind: marginPence < 0 ? 'negative' : 'ok',
    payoutPence: payout,
    marginPence,
    percent: Math.round((marginPence / quoted) * 100),
  };
}
