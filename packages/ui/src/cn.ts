import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The type scale lives in `tailwind-preset.cjs` (`theme.extend.fontSize`), so
 * stock `twMerge` has never heard of `text-caption`, `text-body-sm`, … It
 * falls back to treating them as TEXT COLOUR, which means any `text-<color>`
 * in a later argument silently DELETES the size.
 *
 * That is not theoretical: `<Badge tone="accent-solid">` merged
 * `text-caption` (the badge base) with `text-on-accent` (the tone) and shipped
 * every badge at the inherited 16px instead of 11px — on 43 call sites across
 * all three apps, including the homepage, for as long as the tokens have
 * existed. The contrast reasoning in primitives.tsx ("badge text is 11px") was
 * describing something that never rendered.
 *
 * Teaching tailwind-merge the `text` theme namespace fixes it in one place:
 * `font-size` in its default config is `[{ text: ['base', themeText, …] }]`
 * where `themeText = fromTheme('text')`.
 *
 * SCALE_TEXT must stay identical to the preset's fontSize keys — cn.test.ts
 * asserts exactly that, so adding a token without teaching cn() fails CI.
 */
export const SCALE_TEXT = [
  'caption',
  'meta',
  'body-sm',
  'body',
  'lead',
  'title-xs',
  'title-sm',
  'title',
  'title-md',
  'display-sm',
  'display-xs',
  'display',
  'display-lg',
] as const;

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [...SCALE_TEXT],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
