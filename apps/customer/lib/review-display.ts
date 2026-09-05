const EMPTY_NAME = /^[\s—–-]*$/;

export function reviewBody(raw: string): string {
  const match = raw.match(/^(.*?)\s*\[Stood out:\s*[^\]]+\]\s*$/s);
  return (match?.[1] ?? raw).trim();
}

/** Public attribution for a reviewer: "Aniket Kumar" → "Aniket K.". Every
    multi-word name is masked the same way, so seeded and real authors read as
    one set beside each other and a full surname never reaches the page. */
export function reviewAuthorName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? '';
  if (!trimmed || EMPTY_NAME.test(trimmed)) return 'Verified customer';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
