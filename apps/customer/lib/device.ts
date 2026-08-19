/** UC-style delivery split: the user agent, not the viewport, decides which
    homepage tree is rendered — so each request ships exactly one tree.
    Tablets count as mobile (they get the touch-first layout, like UC). */
export function isMobileUA(ua: string): boolean {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(ua);
}
