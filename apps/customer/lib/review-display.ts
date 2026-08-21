const EMPTY_NAME = /^[\s—–-]*$/;

export function reviewBody(raw: string): string {
  const match = raw.match(/^(.*?)\s*\[Stood out:\s*[^\]]+\]\s*$/s);
  return (match?.[1] ?? raw).trim();
}

export function reviewAuthorName(name: string | null | undefined): string {
  const trimmed = name?.trim() ?? '';
  return trimmed && !EMPTY_NAME.test(trimmed) ? trimmed : 'Verified customer';
}
