const JSON_LD_ESCAPE_RE = /[<>&\u2028\u2029]/g;
const JSON_LD_ESCAPES: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

/**
 * Serialises JSON-LD safely for inline `<script type="application/ld+json">` tags.
 * Escapes `<`, `>`, `&`, U+2028, and U+2029 so `</script>` and HTML/JS breakouts
 * render inert while preserving exact JSON semantics on `JSON.parse`.
 */
export function safeJsonLd(value: unknown): string {
  return (JSON.stringify(value) ?? 'null').replace(
    JSON_LD_ESCAPE_RE,
    (ch) => JSON_LD_ESCAPES[ch] ?? ch,
  );
}
