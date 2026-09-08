/** Short confirmation buzz. Progressive — silently absent where unsupported. */
export function buzz(ms = 10) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    navigator.vibrate(ms);
  }
}
