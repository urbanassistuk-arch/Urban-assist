// ponytail: keyword list, swap for a moderation API if false positives bite.
export const CRISIS_PHRASES = [
  'suicid',
  'kill myself',
  'end my life',
  'self-harm',
  'self harm',
  'want to die',
  'hurt myself',
  'overdose',
  "don't want to be here",
  'no reason to live',
] as const;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function phraseToPattern(phrase: string): string {
  // `suicid` is a stem: match suicide / suicidal / suicidality too.
  if (phrase === 'suicid') return '\\bsuicid\\w*';
  // Match with or without the apostrophe (don't / dont, curly quotes).
  const escaped = escapeRegExp(phrase).replace(/['\u2018\u2019]/g, "['\u2018\u2019]?");
  return `\\b${escaped}\\b`;
}

const CRISIS_RE = new RegExp(CRISIS_PHRASES.map(phraseToPattern).join('|'), 'i');

export function detectCrisis(text: string): boolean {
  if (!text) return false;
  return CRISIS_RE.test(text.toLowerCase());
}
