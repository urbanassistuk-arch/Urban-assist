/**
 * Which optional art actually exists in /public, so components stop probing
 * for files that were never shipped. Before this, the one banner-variant slot
 * fired two failed requests (`-banner.webp`, `-banner.svg`) on every view.
 *
 * Category banner/card/icon art is NOT gated here — that lives in
 * `packages/ui/src/service-media.ts` (`hasServiceBanner` and friends), which is
 * what `ServiceImage` actually consults.
 *
 * Regenerate after adding art:
 *   ls apps/customer/public/images/steps/ | sed -n 's/^step-\([0-9]*\)\.webp$/\1/p'
 */

/** Step indexes with `images/steps/step-N.webp` shipped (2026-08-30 batch:
    brand-palette flat illustrations, transparent). */
const STEP_ART = new Set<number>([1, 2, 3]);

export const hasStepArt = (index: number) => STEP_ART.has(index);
